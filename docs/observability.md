# Observability

Both Workers write one line of JSON per event to Cloudflare Workers Logs. They can also send their
spans to an OTLP destination, which is off: none is configured or approved. The shared code is in
`packages/contracts/src/telemetry/`; `apps/api/src/telemetry.ts` and `apps/web/src/server/telemetry.ts` add
what each Worker calls its requests.

## Reading an event

```json
{
  "timestamp": "2026-12-27T08:45:45.541Z",
  "level": "Error",
  "event": "Request completed.",
  "traceId": "c034fc88f8b155a0757184b04ce825dd",
  "spanId": "f5ed42ef788358bf",
  "worker": "api",
  "operation": "collectors.push",
  "span": "collectors.push",
  "method": "POST",
  "status": 500,
  "outcome": "failed",
  "error": "DatabaseError",
  "failedIn": "collectors.receive",
  "durationMs": 140
}
```

`traceId` is the correlation id: the site makes one per request, and the API's events for that request
have the same one. A run of the schedule has one of its own.

| Field                                            | What it holds                                                                                                                                      |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `worker`                                         | `site` or `api`                                                                                                                                    |
| `operation`                                      | The contract's operation (`adminReads.cvs`), a kind of page (`page.admin.cvs`), `serverFunction`, `schedule.trigger`, `unmatched`                  |
| `span`, `failedIn`                               | The service method that logged this, and the one the error came up in: `<area>.<method>`, as in its `Effect.fn("…")`                               |
| `outcome`, `status`                              | `ok`, `refused` (4xx, the caller's doing) or `failed` (5xx), and the HTTP status                                                                   |
| `durationMs`                                     | Until the answer's headers. In Cloudflare a Worker's clock only moves while it waits, so pure computing counts as 0                                |
| `error`, `reason`                                | The error's tag or class, and its code: `quota`, `job-failed`, or for a query `SQLITE_…`, `overloaded`, `connection`, `timeout`, `locked`, `other` |
| `at`                                             | File, line and column in the bundle, for a bug and for a failed query's innermost error                                                            |
| `stage`                                          | The stage of the scheduled job that failed: `session`, `lists`, `boards`, `companies`, `texts`, `scores`, `trouble`                                |
| `kind`, `code`, `items`, `attempts`, `uncertain` | Background work, as in the `background_jobs` table; `kind` is also where Solid met an error                                                        |

Nothing else can be written. `fields.ts` lists the fields with the shape of their values, and the events
by name; the logger and the tracer drop the rest, a message, a stack and a cause included. An event it
doesn't know becomes `Unnamed event.`. So a new log line needs its event, and a new field its name and shape,
added there. Never add a field for an address, an id from the content, a name, a header or an error's words.

Two more places could repeat private values, and don't:

- Cloudflare's own line per invocation (`invocationLogs`) and its automatic traces are off in
  `infra/src/alchemy.run.ts`. Both hold the request's address, where the Google callback has its code.
  Counts, CPU time and exceeded limits stay visible in the Worker's metrics.
- Better Auth's logger and Solid's error output are replaced: the first prints queries with the session's
  token. The local dev server keeps Solid's, in the terminal only.

## Traces across the two Workers

The site starts every trace itself and tells the API its span in `x-internal-traceparent`. It never reads a
trace a visitor sends: `forward.ts` drops `x-internal-*`, `traceparent`, `tracestate`, `baggage` and `b3` headers, and
`fetchApi`, the only way to the API, sets the header after that, or removes it where there is no span. The API
reads this one header and trusts it because only the site's binding reaches the API.

Chrome opens pages of the site like any visitor, so what a print loads is a trace of its own.

## Finding out why something failed

1. In Cloudflare, open the Worker's logs and filter by `outcome = failed` and the time, or by `operation`.
2. Take the `traceId` and filter both Workers by it. That is the whole request.
3. Read `failedIn`, `error` and `reason`, and the events before the last one.

**"Could not load collector."** Look for `operation = collectors.push`. Its trace has a `Database query failed.` event
with `span = collectors.receive` (or `collectors.requireRow` in the admin). `reason` says what D1 did:
`overloaded`, `connection` and `timeout` pass by themselves, `SQLITE_ERROR` is a schema that doesn't fit. With `other`,
`error` and `at` tell a bug of ours (`TypeError`) from an answer of D1 nobody has named yet.
`Stored data is invalid.` instead means the row was read and breaks its schema.

**A session that can't be checked** (503, "can't check who is signed in"). Look for `Session lookup failed.`; its `reason`
is as above. When Better Auth hid the failed query behind an error of its own, `Sign-in library failed.` right before it has
the query's reason. A `status` of 401 without either event is a visitor who really isn't signed in.

**The schedule.** `Schedule completed.` with `outcome = failed` has the trace; `Scheduled stage failed.` in it names the
stage. `reason = missing-secret` means `CRON_SECRET` isn't set. A page check that fails doesn't fail the run: it is a
`Page check failed.` event.

**No API event in a failed trace** means the binding itself failed. The site's event then has a 503.

## Sending traces somewhere

Off unless `OTEL_EXPORTER_OTLP_ENDPOINT` is set. **No destination is approved.** Before setting one, decide who may hold this data,
where and for how long; it has no content, but it says when the admin was used and for what. Then, per
GitHub environment, staging first:

| Name                          | Kind     | Value                                                                                              |
| ----------------------------- | -------- | -------------------------------------------------------------------------------------------------- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Variable | The base address, https, without credentials or a query. Spans go to `<address>/v1/traces` as JSON |
| `OTEL_EXPORTER_OTLP_HEADERS`  | Secret   | `name=value,other=value`, values percent-encoded, usually a token                                  |

Both Workers get them. A wrong value stops the deployment. To turn export off, remove the variable and deploy.

Only spans are sent; the events stay in Workers Logs. Each request has an exporter of its own, flushed with
`waitUntil` once the answer is ready, and again for work that goes on after it. An export ends after 2 seconds, retries
included, and never changes or delays an answer. Failures are events, never exported:
`Disabling exporter for 60 seconds` (refused or failed; this request sends no more), `Telemetry export timed out.` and
`Telemetry export is misconfigured.`. An export counts as a subrequest of the Worker, a failing one as up to four.

## Trying it locally

Any program that takes a POST will do as the destination:

```bash
node -e 'require("node:http").createServer((q,s)=>{q.pipe(process.stdout);q.on("end",()=>s.end("{}"))}).listen(4318,"127.0.0.1")'
OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4318 pnpm dev
```

The events are in the output of `pnpm dev`. `curl http://localhost:1337/cdn-cgi/handler/scheduled` (the address `pnpm dev`
prints for the API) runs the schedule; it needs `CRON_SECRET`. One page of the admin, followed by parent spans:

```
site page.admin.postings
  site adminReads.postings      the call over the binding
    api adminReads.postings     the API's request
      api auth.requireOwner
        api auth.readSession
      api postings.listPostings
```
