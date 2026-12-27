import { Schema } from "effect";
import { expect, vi } from "vitest";

// Captures what a Worker logs and exports, for the tests of both Workers.

/** Any text or number, typed so an expectation stays checked. */
export const TEXT: unknown = expect.any(String);
export const NUMBER: unknown = expect.any(Number);
export const TRACE_ID: unknown = expect.stringMatching(/^[0-9a-f]{32}$/u);
export const SPAN_ID: unknown = expect.stringMatching(/^[0-9a-f]{16}$/u);

const decodeLine = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
);

const SpanSchema = Schema.Struct({
  traceId: Schema.String,
  spanId: Schema.String,
  parentSpanId: Schema.optional(Schema.String),
  name: Schema.String,
  kind: Schema.Int,
  startTimeUnixNano: Schema.String,
  endTimeUnixNano: Schema.String,
  attributes: Schema.Array(Schema.Struct({ key: Schema.String, value: Schema.Unknown })),
  status: Schema.Struct({ code: Schema.Int, message: Schema.optional(Schema.String) }),
});

const decodeExport = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      resourceSpans: Schema.Array(
        Schema.Struct({
          scopeSpans: Schema.Array(Schema.Struct({ spans: Schema.Array(SpanSchema) })),
        }),
      ),
    }),
  ),
);

/** Everything written to the console from now on, until `vi.restoreAllMocks()`. */
export function captureLog() {
  const lines: string[] = [];
  const write = (...parts: unknown[]) => {
    lines.push(parts.map(String).join(" "));
  };

  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation(write);
  }

  return {
    text: () => lines.join("\n"),
    /** One object per line; throws for a line that is none. */
    events: () => lines.map((line) => decodeLine(line)),
  };
}

/** A destination of exports that keeps them; `receive` answers one as `fetch` would. */
export function captureExports() {
  const bodies: string[] = [];

  return {
    bodies,
    text: () => bodies.join("\n"),
    receive: async (init?: RequestInit): Promise<Response> => {
      bodies.push(await new Response(init?.body ?? null).text());
      return Response.json({});
    },
    spans: () =>
      bodies
        .flatMap((body) => decodeExport(body).resourceSpans)
        .flatMap(({ scopeSpans }) => scopeSpans)
        .flatMap(({ spans }) => spans),
  };
}

/** What `request.ts` gives an export before it ends it. */
export const EXPORT_LIMIT_MS = 2000;

/**
 * Stops the clock, so a test moves an export to its limit instead of waiting for it.
 * Only timeouts and the date: everything else runs on. `vi.useRealTimers()` ends it.
 */
export function stopClock(): void {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
}
