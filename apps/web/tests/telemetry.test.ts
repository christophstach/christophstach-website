import apiWorker from "@christophstach/api/worker";
import { configureServerErrors } from "@solidjs/web";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ownerCookie, signIn } from "../../api/tests/fixtures/admin-client.ts";
import {
  EXPORT_LIMIT_MS,
  captureExports,
  captureLog,
  stopClock,
} from "../../../packages/contracts/tests/fixtures/telemetry.ts";
import { LocalD1, migratedDatabase } from "../../api/tests/fixtures/local-d1.ts";
import { callApi } from "../src/server/private-api.ts";
import { observeSite, reportSiteErrors, siteOperation } from "../src/server/telemetry.ts";
import { type Render, visit } from "./fixtures/visit.ts";

// One trace through both Workers: the site's whole middleware in front, the API Worker
// behind the binding. The destination is played; nothing leaves the test.

const origin = "https://christophstach.dev";
const TRACE = "0af7651916cd43dd8448eb211c80319c";
const FORGED = `00-${TRACE}-b7ad6b7169203331-01`;
const EXPORT = { OTEL_EXPORTER_OTLP_ENDPOINT: "https://telemetry.invalid" };

const state = vi.hoisted(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("TEST", "");
  const allow = { limit: async () => ({ success: true }) };
  const api: { DB?: unknown } = {};
  const site: Record<string, unknown> = {
    APP_STAGE: "production",
    WEB_BUILD_ID: "web-build",
    LIMIT_AUTH: allow,
    LIMIT_COLLECTOR: allow,
    API: { fetch: async (request: Request) => apiFetch(request) },
  };
  return { api, site };
});
vi.mock("/@id/cloudflare:workers", () => ({ env: state.site }));
vi.mock("@christophstach/api/bindings", () => ({ getBindings: async () => state.api }));
vi.mock("@christophstach/api/env", async () => ({
  env: (await import("../../api/tests/fixtures/env.ts")).testEnv,
}));

const SERVER = 2;
const CLIENT = 3;

const apiFetch = vi.fn<(request: Request) => Promise<Response>>();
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
  apiFetch.mockReset();
  apiFetch.mockImplementation((request) => apiWorker.fetch(request, EXPORT, context));

  vi.stubGlobal("fetch", async (input: unknown, init?: RequestInit) => {
    expect(String(input)).toBe("https://telemetry.invalid/v1/traces");
    return sent.receive(init);
  });
});

afterEach(() => {
  vi.useRealTimers();
  configureServerErrors({});
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  sqlite.close();
});

const unreachable: Render = () => {
  throw new Error("The request reached the page render.");
};

/** One request as the site's Worker answers it. */
function ask(path: string, init: RequestInit = {}, render: Render = unreachable) {
  const request = new Request(`${origin}${path}`, { redirect: "manual", ...init });
  return observeSite(request, EXPORT, context, () => visit(request, render));
}

function events() {
  return log.events();
}

async function spans() {
  await Promise.allSettled(after);
  return sent.spans();
}

/** What a page of the admin does: reads through the typed client. */
const adminPage: Render = async () => {
  await callApi((api) => api.adminReads.profile());
  return new Response("page");
};

it("follows a page from the site through the binding to the query's service", async () => {
  const response = await ask(
    "/admin/content/profile",
    { headers: { cookie: await ownerCookie() } },
    adminPage,
  );
  const found = await spans();
  const byId = new Map(found.map((span) => [span.spanId, span]));
  const path: string[] = [];

  for (
    let span = found.find(({ name }) => name === "profile.loadProfile");
    span !== undefined;
    span = byId.get(span.parentSpanId ?? "")
  ) {
    path.push(`${span.name} ${span.kind}`);
  }

  expect(await response.text()).toBe("page");
  expect(path).toEqual([
    "profile.loadProfile 1",
    `adminReads.profile ${SERVER}`,
    `adminReads.profile ${CLIENT}`,
    `page.admin.content ${SERVER}`,
  ]);
  // The page guard asked for the session first, in the same trace.
  expect(events()).toMatchObject([
    { worker: "api", operation: "auth.session" },
    { worker: "api", operation: "adminReads.profile" },
    { worker: "site", operation: "page.admin.content", status: 200, outcome: "ok" },
  ]);
  expect(new Set([...events(), ...found].map(({ traceId }) => traceId)).size).toBe(1);
});

it("takes no trace from a visitor, whatever header it comes in", async () => {
  const names = ["traceparent", "x-internal-traceparent", "X-Internal-Other", "x-b3-traceid", "b3"];
  const headers = new Headers({ tracestate: "a=sentinel", baggage: "a=sentinel" });
  for (const name of names) {
    headers.set(name, FORGED);
  }
  const response = await ask("/api/cv-website", { headers });
  const [asked] = apiFetch.mock.calls[0] ?? [];
  const found = await spans();
  const call = found.find(({ kind }) => kind === CLIENT);

  expect(response.status).toBe(200);
  expect(asked?.headers.get("x-internal-traceparent")).toBe(
    `00-${call?.traceId}-${call?.spanId}-01`,
  );
  expect(call?.traceId).not.toBe(TRACE);
  for (const name of [
    "traceparent",
    "tracestate",
    "baggage",
    "b3",
    "x-b3-traceid",
    "x-internal-other",
  ]) {
    expect(asked?.headers.has(name), name).toBe(false);
  }
  expect(`${log.text()}${sent.text()}`).not.toMatch(/sentinel|0af7651916cd43dd/u);
});

it("drops a visitor's trace even where the site has none of its own", async () => {
  await visit(
    new Request(`${origin}/api/cv-website`, { headers: { "x-internal-traceparent": FORGED } }),
    unreachable,
  );

  expect(apiFetch.mock.calls[0]?.[0].headers.has("x-internal-traceparent")).toBe(false);
  expect(events()[0]?.["traceId"]).not.toBe(TRACE);
});

it.each<[kind: string, destination: () => Promise<Response>]>([
  ["refused", async () => new Response("sentinel", { status: 403 })],
  [
    "failing",
    async () => {
      throw new Error("sentinel");
    },
  ],
  // It never answers.
  ["silent", () => new Promise(() => {})],
])("answers the same with a %s destination", async (_kind, destination) => {
  const plain = await ask("/api/cv-website");
  const body = await plain.text();
  await Promise.allSettled(after);
  vi.stubGlobal("fetch", destination);
  after = [];
  stopClock();

  // No time passes until the answer is there, so it can't have waited for an export.
  const response = await ask("/api/cv-website");

  expect(response.status).toBe(plain.status);
  expect(await response.text()).toBe(body);
  expect([...response.headers]).toEqual([...plain.headers]);
  // The site's export and the API's.
  expect(after).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(EXPORT_LIMIT_MS);
  const ended = await Promise.allSettled(after);
  expect(ended.map(({ status }) => status)).toEqual(["fulfilled", "fulfilled"]);
  expect(log.text()).not.toContain("sentinel");
});

it("tells an API that can't be reached from one that failed", async () => {
  apiFetch.mockRejectedValue(new TypeError("sentinel"));
  const response = await ask("/api/cv-website");
  const found = await spans();

  expect(response.status).toBe(503);
  expect(events()).toMatchObject([
    { worker: "site", operation: "publicData.cvWebsite", status: 503, outcome: "failed" },
  ]);
  expect(new Set(found.map(({ kind }) => kind))).toEqual(new Set([SERVER, CLIENT]));
  expect(found).toHaveLength(2);
  expect(sent.text()).toContain("ApiUnreachableError");
  expect(`${log.text()}${sent.text()}`).not.toContain("sentinel");
});

it("answers a page that throws with a code in the exception, too", async () => {
  await expect(
    ask("/legal-notice", {}, () => {
      throw new TypeError("sentinel");
    }),
  ).rejects.toThrow(/^page\.other failed: TypeError\.$/u);
  expect(log.text()).not.toContain("sentinel");
});

it("logs what Solid meets while rendering in codes, in the request's trace", async () => {
  reportSiteErrors();
  const { renderToStream } = await import("@solidjs/web");
  const response = await ask("/", {}, async () => {
    try {
      await renderToStream(() => {
        throw new RangeError("sentinel");
      });
    } catch {
      // What a page makes of it is Solid's business; this is about the log.
    }
    return new Response("page");
  });

  expect(response.status).toBe(200);
  expect(events()[0]).toMatchObject({
    event: "Site code failed.",
    kind: "render",
    error: "RangeError",
    operation: "page.home",
    traceId: events().at(-1)?.["traceId"],
  });
  expect(log.text()).not.toContain("sentinel");
});

it.each([
  ["GET", "/", "page.home"],
  ["GET", "/admin", "page.admin"],
  ["GET", "/admin/applications/sentinel-company", "page.admin.applications"],
  ["GET", "/admin/sentinel", "page.admin"],
  ["GET", "/api/auth/callback/google", "auth.googleCallback"],
  ["POST", "/api/auth/sentinel", "auth.other"],
  ["POST", "/_server/sentinel", "serverFunction"],
  ["GET", "/robots.txt", "site.robots"],
  ["GET", "/sentinel", "page.other"],
])("calls %s %s %s", (method, path, name) => {
  expect(siteOperation(method, path)).toBe(name);
});
