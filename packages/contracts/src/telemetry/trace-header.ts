import { Option, type Tracer } from "effect";
import { Headers, HttpTraceContext } from "effect/http";

/**
 * How the site tells the API which trace a call belongs to: a W3C `traceparent` under a name
 * of our own. A visitor can send a `traceparent`, and one was never asked for, so neither
 * Worker reads that. The site drops every `x-internal-*` header it is sent and sets this one
 * itself, last; the API can be reached through the site alone.
 */
const TRACE_HEADER = "x-internal-traceparent";

function traceHeaderOf(span: Tracer.Span): string {
  return HttpTraceContext.toHeaders(span)["traceparent"] ?? "";
}

/** The span a call was made in, or undefined where the header is missing or malformed. */
function readTraceHeader(headers: globalThis.Headers): Tracer.ExternalSpan | undefined {
  const traceparent = headers.get(TRACE_HEADER);

  return traceparent === null
    ? undefined
    : Option.getOrUndefined(HttpTraceContext.w3c(Headers.fromInput({ traceparent })));
}

export { TRACE_HEADER, readTraceHeader, traceHeaderOf };
