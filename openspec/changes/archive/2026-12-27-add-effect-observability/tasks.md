# Tasks

## 1. Structured events

- [x] 1.1 Enable observability in each Alchemy Worker and compose the JSON logger into the Effect runtime. Verify parseable completion and error events from local requests and cron.
- [x] 1.2 Name service methods with Effect.fn and annotate safe context. Check trace fixtures for service operation, correlation, duration and outcome on both success and failure.
- [x] 1.3 Remove raw scheduled error bodies and sanitize serialized causes. Inject sentinel credentials, email and document content and verify none appear in output or thrown errors.

## 2. Bound service tracing

- [x] 2.1 With the API binding available, propagate trusted trace headers and register OTLP request flushing with waitUntil. Test parent-child correlation, timeout and exporter failure without altering the response.
- [x] 2.2 Document allowed fields, approved destination configuration and troubleshooting. Verify a trace can be followed using only safe fields in a local capture.

## 3. Integrated verification

- [x] 3.1 Run pnpm check on the pinned Node version and confirm formatting, lint, design checks, typechecking, the full test suite and build pass.
