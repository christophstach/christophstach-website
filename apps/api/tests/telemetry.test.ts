import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import worker from "../src/worker.ts";
import { ownerCookie, signIn } from "./fixtures/admin-client.ts";
import {
  NUMBER,
  SPAN_ID,
  TEXT,
  TRACE_ID,
  captureExports,
  captureLog,
} from "../../../packages/contracts/tests/fixtures/telemetry.ts";
import { LocalD1, migratedDatabase } from "./fixtures/local-d1.ts";

// The API Worker's telemetry over the real contract, sign-in and a migrated database: what
// it logs and exports for requests and the schedule, and that nothing private is in either.

const TRACE = "0af7651916cd43dd8448eb211c80319c";
const CRON_SECRET = "sentinel-cron-secret-0123456789";
const EXPORT = {
  OTEL_EXPORTER_OTLP_ENDPOINT: "https://telemetry.invalid",
  OTEL_EXPORTER_OTLP_HEADERS: "authorization=sentinel-export-token",
};

const state = vi.hoisted((): { api: { DB?: unknown } } => {
  // Better Auth checks no origin when it finds itself in a test.
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("TEST", "");
  return { api: {} };
});
vi.mock("../src/bindings.ts", () => ({ getBindings: async () => state.api }));
vi.mock("../src/env.ts", async () => ({
  env: {
    ...(await import("./fixtures/env.ts")).testEnv,
    CRON_SECRET: "sentinel-cron-secret-0123456789",
  },
}));

let sqlite = migratedDatabase();
let log = captureLog();
let sent = captureExports();
let after: Promise<unknown>[] = [];

const context = {
  waitUntil: (work: Promise<unknown>) => {
    after.push(work);
  },
};

beforeEach(() => {
  sqlite = migratedDatabase();
  state.api.DB = new LocalD1(sqlite);
  signIn(sqlite);
  log = captureLog();
  sent = captureExports();
  after = [];

  // The capture: nothing is sent anywhere.
  vi.stubGlobal("fetch", async (input: unknown, init?: RequestInit) => {
    if (String(input) !== "https://telemetry.invalid/v1/traces") {
      throw new Error("sentinel-provider-body: unexpected fetch.");
    }
    return sent.receive(init);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  sqlite.close();
});

function ask(path: string, init: RequestInit = {}, bindings: unknown = {}): Promise<Response> {
  return worker.fetch(new Request(`https://christophstach.dev${path}`, init), bindings, context);
}

async function askAsOwner(path: string, bindings: unknown = {}, headers: HeadersInit = {}) {
  const all = new Headers(headers);
  all.set("cookie", await ownerCookie());
  return ask(path, { headers: all }, bindings);
}

function events() {
  return log.events();
}

function completed() {
  return events().filter(({ event }) => event === "Request completed.");
}

/** Every exported span, once the Worker's work after the answer is done. */
async function spans() {
  await Promise.allSettled(after);
  return sent.spans();
}

/** Runs the schedule and waits for it; answers how each part of it ended. */
async function runSchedule(bindings: unknown) {
  worker.scheduled({}, bindings, context);
  // Work may add work.
  await vi.waitFor(
    async () => {
      const count = after.length;
      await Promise.allSettled(after);
      expect(after).toHaveLength(count);
    },
    { timeout: 20_000 },
  );
  return Promise.allSettled(after);
}

describe("requests", () => {
  it("log one event that names the operation, and export its services in one trace", async () => {
    const response = await askAsOwner("/api/admin/profile?note=sentinel", EXPORT);
    const found = await spans();

    expect(response.status).toBe(200);
    expect(events()).toEqual([
      {
        timestamp: TEXT,
        level: "Info",
        event: "Request completed.",
        traceId: TRACE_ID,
        spanId: SPAN_ID,
        worker: "api",
        operation: "adminReads.profile",
        span: "adminReads.profile",
        method: "GET",
        status: 200,
        outcome: "ok",
        durationMs: NUMBER,
      },
    ]);

    const root = found.find(({ name }) => name === "adminReads.profile");
    expect(found.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        "adminReads.profile",
        "auth.requireOwner",
        "auth.readSession",
        "profile.loadProfile",
      ]),
    );
    expect(new Set(found.map(({ traceId }) => traceId))).toEqual(
      new Set([events()[0]?.["traceId"]]),
    );
    expect(root?.parentSpanId).toBeUndefined();
    expect(found.find(({ name }) => name === "profile.loadProfile")?.parentSpanId).toBe(
      root?.spanId,
    );
    expect(root?.attributes.map(({ key }) => key).toSorted()).toEqual([
      "durationMs",
      "method",
      "outcome",
      "status",
    ]);
    for (const span of found) {
      expect(span.status.code).toBe(0);
      expect(BigInt(span.endTimeUnixNano)).toBeGreaterThanOrEqual(BigInt(span.startTimeUnixNano));
    }
  });

  it("tell a failed query by codes: which one, why, and in which request", async () => {
    sqlite.exec("drop table collectors");
    const response = await ask(
      "/api/collectors/sentinel-collector",
      {
        method: "POST",
        headers: { authorization: "Bearer sentinel-secret", "content-type": "application/json" },
        body: JSON.stringify({ plain: "sentinel mail from sentinel@example.com" }),
      },
      EXPORT,
    );
    const found = await spans();

    expect(response.status).toBe(500);
    expect(await response.text()).toBe("Could not load collector.");
    const [query, request] = events();
    expect(query).toMatchObject({
      level: "Warn",
      event: "Database query failed.",
      operation: "collectors.push",
      span: "collectors.receive",
      reason: "other",
      error: "Error",
      traceId: request?.["traceId"],
    });
    expect(request).toMatchObject({
      level: "Error",
      event: "Request completed.",
      operation: "collectors.push",
      status: 500,
      outcome: "failed",
      error: "DatabaseError",
      failedIn: "collectors.receive",
    });
    expect(found.find(({ name }) => name === "collectors.receive")?.status).toEqual({
      code: 2,
      message: "DatabaseError",
    });
    expect(found.find(({ name }) => name === "collectors.push")?.status).toEqual({
      code: 2,
      message: "DatabaseError",
    });
    expect(`${log.text()}${sent.text()}`).not.toContain("sentinel");
  });

  it("tell why a session couldn't be read, without the token of the query", async () => {
    sqlite.exec("drop table session");
    const cookie = await ownerCookie();
    const response = await askAsOwner("/api/admin/profile", EXPORT);
    await spans();

    expect(response.status).toBe(503);
    expect(events()).toMatchObject([
      // Better Auth's own words quote the query.
      { event: "Sign-in library failed.", reason: "other", span: "auth.readSession" },
      { event: "Session lookup failed.", span: "auth.readSession" },
      {
        event: "Request completed.",
        operation: "adminReads.profile",
        status: 503,
        error: "ServiceUnavailableError",
        failedIn: "auth.readSession",
      },
    ]);
    const output = `${log.text()}${sent.text()}`;
    expect(output).not.toContain("a".repeat(64));
    expect(output).not.toContain(cookie.split("=")[1]);
  });

  it("log stored data that breaks its rules by its place alone", async () => {
    sqlite.exec("pragma ignore_check_constraints = on");
    sqlite.exec("update cv_profile set links = '[{\"sentinel\":1}]'");
    const response = await askAsOwner("/api/admin/profile", EXPORT);
    await spans();

    expect(response.status).toBe(500);
    expect(events()).toMatchObject([
      { event: "Stored data is invalid.", span: "profile.loadProfile" },
      { event: "Request completed.", error: "DatabaseError", failedIn: "profile.loadProfile" },
    ]);
    expect(`${log.text()}${sent.text()}`).not.toContain("sentinel");
  });

  it("are refused, not failed, where the caller is at fault", async () => {
    await ask("/api/admin/profile");
    await ask("/sentinel?code=sentinel");
    await ask("/api/auth/callback/github?code=sentinel-code&state=sentinel-state");

    expect(completed()).toMatchObject([
      {
        level: "Info",
        operation: "adminReads.profile",
        status: 401,
        outcome: "refused",
        error: "UnauthorizedError",
        failedIn: "auth.requireOwner",
      },
      { operation: "unmatched", status: 404, outcome: "refused" },
      { operation: "auth.githubCallback" },
    ]);
    expect(log.text()).not.toContain("sentinel");
  });

  it("join the trace the site names, and no other", async () => {
    const parent = `00-${TRACE}-b7ad6b7169203331-01`;

    await askAsOwner("/api/admin/profile", EXPORT, { "x-internal-traceparent": parent });
    expect((await spans()).find(({ name }) => name === "adminReads.profile")).toMatchObject({
      traceId: TRACE,
      parentSpanId: "b7ad6b7169203331",
    });
    expect(events()[0]).toMatchObject({ traceId: TRACE });

    await ask("/api/admin/profile", { headers: { traceparent: parent, b3: parent.slice(3) } });
    expect(events()[1]?.["traceId"]).not.toBe(TRACE);
  });
});

describe("the schedule", () => {
  it("logs its run and the job's request in one trace", async () => {
    sqlite.exec("delete from cv_entry_picks; delete from cvs;");
    const ended = await runSchedule({ CRON_SECRET, ...EXPORT });
    const found = await spans();

    expect(ended.every(({ status }) => status === "fulfilled")).toBe(true);
    const [job, run] = events().filter(({ event }) => String(event).endsWith("completed."));
    expect(job).toMatchObject({ operation: "schedule.run", status: 200, outcome: "ok" });
    expect(run).toMatchObject({
      event: "Schedule completed.",
      operation: "schedule.trigger",
      status: 200,
      outcome: "ok",
      traceId: job?.["traceId"],
      durationMs: NUMBER,
    });
    const trigger = found.find(({ name }) => name === "schedule.trigger");
    expect(found.find(({ name }) => name === "schedule.run")?.parentSpanId).toBe(trigger?.spanId);
    expect(new Set(found.map(({ traceId }) => traceId)).size).toBe(1);
  });

  it("names the stage that failed and a code, and nothing of the failure", async () => {
    sqlite.exec("alter table cvs rename to sentinel_table");
    const ended = await runSchedule({ CRON_SECRET, ...EXPORT });

    const failed = ended.flatMap((end) => (end.status === "rejected" ? [String(end.reason)] : []));
    expect(failed).toEqual(["Error: schedule.trigger failed: ScheduleError job-failed 500."]);
    expect(events()).toMatchObject([
      { event: "Database query failed.", span: "cvs.listCvs" },
      { event: "Scheduled stage failed.", level: "Error", stage: "lists", error: "DatabaseError" },
      { event: "Request completed.", operation: "schedule.run", failedIn: "cvs.listCvs" },
      { event: "Schedule completed.", error: "ScheduleError", reason: "job-failed", status: 500 },
    ]);
    expect(new Set(events().map(({ traceId }) => traceId)).size).toBe(1);
    expect(`${log.text()}${sent.text()}${failed.join("\n")}`).not.toContain("sentinel");
  });

  it("keeps a provider's words out of everything", async () => {
    // Every site it asks, and Chrome, fail with words that quote a token and an address.
    const words = "sentinel-token for sentinel@example.com";
    vi.stubGlobal("fetch", async (input: unknown, init?: RequestInit) => {
      if (String(input).startsWith("https://telemetry.invalid/")) {
        return sent.receive(init);
      }
      return new Response(words, { status: 500, statusText: "sentinel" });
    });
    Object.assign(state.api, {
      BROWSER: {
        fetch: async () => {
          throw new Error(words);
        },
      },
      AI: {
        run: async () => {
          throw new Error(words);
        },
      },
    });
    sqlite.exec(`
      insert into job_postings(id, source, external_id, url, title, company, description)
      values ('sentinel-posting', 'web', 'sentinel-1', 'https://example.com/sentinel', 'sentinel title', 'sentinel GmbH', 'sentinel ad');
    `);
    const ended = await runSchedule({ CRON_SECRET, ...EXPORT });
    const failed = ended.flatMap((end) => (end.status === "rejected" ? [String(end.reason)] : []));

    expect(events()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ event: "Background work failed.", kind: TEXT }),
        expect.objectContaining({ event: "Page check failed.", error: TEXT }),
      ]),
    );
    expect(sent.text()).toContain("scoring.scoreOne");
    expect(`${log.text()}${sent.text()}${failed.join("\n")}`).not.toContain("sentinel");
  }, 60_000);
});

it("is on for both Workers, without the lines that hold addresses", () => {
  const stack = readFileSync(
    resolve(import.meta.dirname, "../../../infra/src/alchemy.run.ts"),
    "utf8",
  );

  expect(stack.match(/^ {6}observability,$/gmu)).toHaveLength(2);
  expect(stack).toContain("logs: { enabled: true, invocationLogs: false");
  expect(stack).toContain("traces: { enabled: false }");
});
