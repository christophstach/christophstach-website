# Tasks

## 1. Admission policy

- [x] 1.1 Define budgets for OAuth start, auth handlers, both cron aliases, collector pushes and browser writes. Test route classification including Solid actions and unrecognized methods.
- [x] 1.2 Add Alchemy rate-limit bindings and typed configuration. Verify with a fake limiter that exhaustion returns 429 with Retry-After before any side effect and unavailability returns 503.
- [x] 1.3 Document the budgets and client keys in README and compare synthetic mail batches against the proposed byte ceilings.

## 2. Request enforcement

- [x] 2.1 Implement bounded reading before JSON and auth parsing. Test limit minus one, exact limit, oversized declared and streamed bodies and no writes on 413.
- [x] 2.2 Enforce trusted browser Origin and preserve existing authorization. Test exact, missing and foreign origins, valid OAuth state, active and paused collectors and bearer-only cron access.
- [x] 2.3 Add safe typed errors and exercise a successful login redirect and a representative Gmail POST in the local Worker. Verify independent quotas and no credential disclosure.

## 3. Integrated verification

- [x] 3.1 Run pnpm check on the pinned Node version and confirm formatting, lint, design checks, typechecking, the full test suite and build pass.
