# Design

## Context

The Effect runtime wraps a shared DatabaseLive layer. Cron errors currently interpolate response text. The web Worker will split into two independently observable services.

## Goals / Non-Goals

Correlate operations without including request bodies, identifiers from CVs, mail or credentials. Keep telemetry independent of business success.

## Decisions

Compose Logger.layer([Logger.consoleJson]) with existing layers. Use Effect.fn named service methods and annotateLogs with an allowlist of generated request ID, operation, status, duration and safe error tag. Replace raw cause serialization and scheduled body interpolation. Enable observability on each Worker. Manual console events would bypass context propagation.

Extract trusted trace context on internal requests only. After the split, propagate trace headers through the binding, export with effect/observability and register the per-request OtlpExporter.Flusher flush in ctx.waitUntil. Keep exporter credentials private and bound export time. Record exporter failures safely without recursively exporting them.

### Decided while implementing, after the split

- Not `Logger.consoleJson`: it prints causes, and a `DatabaseError` quotes the query. A logger and a tracer in `packages/contracts/src/telemetry` write listed events and fields only, whatever they are given.
- `invocationLogs` and Cloudflare's automatic traces are off: both hold addresses, the OAuth callback's code among them.
- The trace travels in `x-internal-traceparent`, set by the site's `fetchApi` after `forward.ts` stripped the visitor's headers. Neither Worker reads `traceparent`.
- One exporter per request, since a request in Workers can't use another's connections. Spans are exported, logs are not, so a failed export can't cause another.
- Export needs `OTEL_EXPORTER_OTLP_ENDPOINT`. No destination is approved; see `docs/observability.md`.

## Risks / Trade-offs

- Automatic span attributes can include sensitive URLs → explicitly sanitize names, attributes, events and error paths and run sentinel checks on the final serialized output.

## Migration Plan

Can begin on the current Worker. Complete split tracing with extract-api-worker using an approved OTLP destination. If export fails, retain local JSON logging and remove the failing export integration.
