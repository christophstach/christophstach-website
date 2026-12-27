import { Cause, Effect } from "effect";
import { afterEach, expect, it, vi } from "vitest";
import { operationAt } from "../src/index.ts";
import { readExportSettings } from "../src/telemetry/export-settings.ts";
import { eventName, failureOf, safeFields, thrown } from "../src/telemetry/fields.ts";
import { type Observed, observe } from "../src/telemetry/request.ts";
import { readTraceHeader } from "../src/telemetry/trace-header.ts";
import {
  EXPORT_LIMIT_MS,
  NUMBER,
  SPAN_ID,
  TEXT,
  TRACE_ID,
  captureExports,
  captureLog,
  stopClock,
} from "./fixtures/telemetry.ts";

// What both Workers' telemetry is made of. Every private value here starts with "private".

const ENDPOINT = { OTEL_EXPORTER_OTLP_ENDPOINT: "https://telemetry.invalid/otlp/" };

const HERE: unknown = expect.stringMatching(/^telemetry\.test\.ts:\d+:\d+$/u);

const ok = async () => ({ status: 200 });

function readSettings(endpoint: string, headers?: string) {
  return readExportSettings({
    OTEL_EXPORTER_OTLP_ENDPOINT: endpoint,
    OTEL_EXPORTER_OTLP_HEADERS: headers,
  });
}

function readTrace(headers: HeadersInit) {
  return readTraceHeader(new Headers(headers));
}

/** Observes one operation as a Worker does; `settled` waits for all it passed to `waitUntil`. */
function operation<A extends { readonly status: number }>(
  run: (observed: Observed) => Promise<A>,
  bindings: unknown = {},
) {
  const after: Promise<unknown>[] = [];
  const waitUntil = (work: Promise<unknown>) => {
    after.push(work);
  };
  const answer = observe(
    { worker: "api", bindings, waitUntil },
    { name: "adminReads.cvs", method: "GET" },
    run,
  );
  return { answer, after, settled: async () => Promise.allSettled(after) };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("writes the fields it knows, in the shape they have, and drops the rest", () => {
  expect(
    safeFields({
      operation: "adminReads.cvs",
      status: 200,
      uncertain: false,
      at: "worker.js:12:3",
      // Known names with something else in them.
      error: "private words from a provider",
      reason: "private@example.com",
      failedIn: "/admin/applications/private",
      stage: { private: true },
      items: "private",
      // Unknown names.
      message: "private",
      url: "https://example.com/?code=private",
      toString: "private",
    }),
  ).toEqual({
    operation: "adminReads.cvs",
    status: 200,
    uncertain: false,
    at: "worker.js:12:3",
  });
  expect(eventName("Request completed.")).toBe("Request completed.");
  expect(eventName("Failed for private@example.com")).toBe("Unnamed event.");
});

it("tells an error by its tag or class and a bug by its place, never by its message", () => {
  const bug = new TypeError("private\n    at private.js:1:2");
  const named = Object.assign(new Error("private"), { name: "private" });

  expect(
    thrown({ _tag: "AiScoringError", reason: "quota", status: 502, message: "private" }),
  ).toEqual({ error: "AiScoringError", reason: "quota", status: 502 });
  expect(thrown({ _tag: "X", reason: { _tag: "StatusCodeError", private: 1 } })).toEqual({
    error: "X",
    reason: "StatusCodeError",
  });
  expect(thrown(bug)).toEqual({
    error: "TypeError",
    at: HERE,
  });
  expect(thrown(named)).toMatchObject({ error: "unknown" });
  expect(thrown("private")).toEqual({ error: "unknown", at: undefined });
  expect(failureOf(Cause.empty)).toBeUndefined();
  expect(failureOf(Cause.interrupt(1))).toEqual({ error: "Interrupted" });
});

it("logs one line of JSON per event, with its trace and without what isn't allowed", async () => {
  const log = captureLog();
  const { answer } = operation(async ({ context }) => {
    await Effect.runPromiseWith(context)(
      Effect.logWarning("Database query failed.", { reason: "timeout", params: "private" }).pipe(
        Effect.andThen(Effect.logError("private", new Error("private"), Cause.die("private"))),
        Effect.annotateLogs({ stage: "lists", email: "private@example.com" }),
        Effect.withSpan("cvs.listCvs", { attributes: { id: "private" } }),
      ),
    );
    return { status: 200 };
  });
  await answer;

  const [failed, unnamed, completed] = log.events();
  expect(failed).toEqual({
    timestamp: TEXT,
    level: "Warn",
    event: "Database query failed.",
    traceId: TRACE_ID,
    spanId: SPAN_ID,
    worker: "api",
    operation: "adminReads.cvs",
    span: "cvs.listCvs",
    stage: "lists",
    reason: "timeout",
  });
  expect(unnamed).toMatchObject({ event: "Unnamed event.", traceId: failed?.["traceId"] });
  expect(completed).toMatchObject({
    level: "Info",
    event: "Request completed.",
    traceId: failed?.["traceId"],
    outcome: "ok",
    status: 200,
    durationMs: NUMBER,
  });
  expect(log.text()).not.toContain("private");
});

it.each([
  [200, "ok"],
  [302, "ok"],
  [404, "refused"],
  [503, "failed"],
])("calls a %i %s", async (status, outcome) => {
  const log = captureLog();

  await operation(async () => ({ status })).answer;

  expect(log.events()).toMatchObject([{ status, outcome }]);
});

it("throws on what was thrown as a code", async () => {
  const log = captureLog();
  const { answer } = operation(async () => {
    throw new TypeError("private");
  });

  await expect(answer).rejects.toThrow(/^adminReads\.cvs failed: TypeError\.$/u);
  expect(log.events()).toMatchObject([{ outcome: "failed", error: "TypeError" }]);
  expect(log.text()).not.toContain("private");
});

it("exports nothing without an endpoint, and says so where the settings are wrong", async () => {
  const send = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", send);
  const log = captureLog();
  const runs = [
    operation(ok),
    operation(ok, { OTEL_EXPORTER_OTLP_ENDPOINT: "" }),
    operation(ok, { OTEL_EXPORTER_OTLP_ENDPOINT: "http://telemetry.invalid/private" }),
  ];

  await expect(Promise.all(runs.map(({ answer }) => answer))).resolves.toHaveLength(3);
  expect(runs.flatMap(({ after }) => after)).toEqual([]);
  expect(send).not.toHaveBeenCalled();
  expect(
    log.events().filter(({ event }) => event === "Telemetry export is misconfigured."),
  ).toHaveLength(1);
  expect(log.text()).not.toContain("private");
});

it("reads the export's settings as OpenTelemetry writes them", () => {
  expect(
    readSettings("https://a.example/otlp/", "authorization=Basic%20abc==, x-team=one"),
  ).toEqual({
    url: "https://a.example/otlp/v1/traces",
    headers: { authorization: "Basic abc==", "x-team": "one" },
  });
  expect(readSettings("http://127.0.0.1:4318")).toMatchObject({
    url: "http://127.0.0.1:4318/v1/traces",
  });
  expect(readSettings("https://user:pass@a.example")).toBe("invalid");
  expect(readSettings("https://a.example/?key=1")).toBe("invalid");
  expect(readSettings("https://a.example", "no value")).toBe("invalid");
  expect(readSettings("https://a.example", "x=%")).toBe("invalid");
});

it("answers before an export starts, and the same when it fails", async () => {
  stopClock();
  const log = captureLog();
  const send = vi.fn<typeof fetch>(async () => {
    throw new Error("private");
  });
  vi.stubGlobal("fetch", send);
  const { answer, settled } = operation(
    async () => {
      expect(send).not.toHaveBeenCalled();
      return { status: 200 };
    },
    { ...ENDPOINT, OTEL_EXPORTER_OTLP_HEADERS: "authorization=private-token" },
  );

  await expect(answer).resolves.toEqual({ status: 200 });
  // It tries again until its time is up.
  await vi.advanceTimersByTimeAsync(EXPORT_LIMIT_MS);
  await expect(settled()).resolves.toMatchObject([{ status: "fulfilled" }]);
  expect(send).toHaveBeenCalled();
  // Told in the log alone; an export about an export would never end.
  expect(log.events().filter(({ event }) => event !== "Request completed.")).not.toEqual([]);
  expect(log.text()).not.toContain("private");
});

it("tells a refused export by its code", async () => {
  const log = captureLog();
  const send = vi.fn<typeof fetch>(async () => new Response("private", { status: 401 }));
  vi.stubGlobal("fetch", send);
  const { answer, settled } = operation(async () => ({ status: 200 }), ENDPOINT);

  await answer;
  await settled();
  expect(send).toHaveBeenCalledOnce();
  expect(log.events().at(-1)).toMatchObject({
    event: "Disabling exporter for 60 seconds",
    level: "Warn",
    error: "HttpClientError",
    reason: "StatusCodeError",
  });
  expect(log.text()).not.toContain("private");
});

it("gives up on a silent destination after two seconds, with the answer long gone", async () => {
  stopClock();
  const log = captureLog();
  let aborted = false;
  vi.stubGlobal(
    "fetch",
    async (_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          aborted = true;
          reject(new Error("aborted"));
        });
      }),
  );
  const { answer, settled } = operation(async () => ({ status: 200 }), ENDPOINT);
  let ended = false;
  const ending = (async () => {
    await answer;
    await settled();
    ended = true;
  })();

  // Without any time passing: the answer waits for no export.
  await expect(answer).resolves.toEqual({ status: 200 });
  await vi.advanceTimersByTimeAsync(EXPORT_LIMIT_MS - 1);
  expect({ aborted, ended }).toEqual({ aborted: false, ended: false });
  await vi.advanceTimersByTimeAsync(1);
  await ending;

  expect(aborted).toBe(true);
  expect(log.events().at(-1)).toMatchObject({ event: "Telemetry export timed out." });
});

it("exports the spans of work that goes on after the answer, and leaves its failure alone", async () => {
  captureLog();
  const { bodies, receive } = captureExports();
  vi.stubGlobal("fetch", async (url: unknown, init?: RequestInit) => {
    expect(String(url)).toBe("https://telemetry.invalid/otlp/v1/traces");
    return receive(init);
  });
  const { promise: later, resolve: release } = Promise.withResolvers<undefined>();
  const { answer, settled } = operation(async ({ context, keep }) => {
    keep(
      Effect.runPromiseWith(context)(
        Effect.promise(() => later).pipe(
          Effect.andThen(Effect.die("private")),
          Effect.withSpan("scoring.scoreOne"),
        ),
      ),
    );
    return { status: 200 };
  }, ENDPOINT);

  await answer;
  await vi.waitFor(() => {
    expect(bodies).toHaveLength(1);
  });
  expect(bodies[0]).toContain("adminReads.cvs");
  release(undefined);
  await expect(settled()).resolves.toMatchObject([
    { status: "rejected", reason: "private" },
    { status: "fulfilled" },
  ]);
  expect(bodies).toHaveLength(2);
  expect(bodies[1]).toContain("scoring.scoreOne");
  expect(bodies.join("\n")).not.toContain("private");
});

it("takes a trace from its own header alone, and only a well-formed one", () => {
  const trace = "0af7651916cd43dd8448eb211c80319c";

  expect(readTrace({ "x-internal-traceparent": `00-${trace}-b7ad6b7169203331-01` })).toMatchObject({
    traceId: trace,
    spanId: "b7ad6b7169203331",
  });
  expect(readTrace({ traceparent: `00-${trace}-b7ad6b7169203331-01` })).toBeUndefined();
  expect(readTrace({ b3: `${trace}-b7ad6b7169203331-1` })).toBeUndefined();
  expect(readTrace({ "x-internal-traceparent": "private" })).toBeUndefined();
});

it("names an operation by its address, never repeating the address", () => {
  expect(operationAt("GET", "/api/admin/cvs")).toBe("adminReads.cvs");
  expect(operationAt("HEAD", "/christoph-stach-cv.pdf")).toBe("publicDocuments.cv");
  expect(operationAt("POST", "/api/collectors/private")).toBe("collectors.push");
  expect(operationAt("DELETE", "/api/collectors/private")).toBeUndefined();
  expect(operationAt("GET", "/private")).toBeUndefined();
});
