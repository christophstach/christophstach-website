# Proposal

## Why

OAuth entry and collector ingestion can trigger work without a Workers rate-limit binding. The collector reads JSON without an application byte ceiling.

## What Changes

- Apply separate rate budgets to public entry points and enforce byte ceilings before parsing.
- Reject foreign browser writes while preserving GitHub redirects, authenticated Gmail pushes and cron calls.

## Capabilities

### New Capabilities

- `request-admission` covers admission rules for sign-in, browser writes and machine endpoints.

### Modified Capabilities

None.

## Impact

Alchemy bindings, middleware, Better Auth dispatch, collector ingestion and error responses. Clients exceeding limits receive 413 or 429.
