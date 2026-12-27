# Proposal

## Why

The shared Effect runtime lacks structured logging and named service spans. The scheduled handler can include an entire response body in a thrown error.

## What Changes

- Enable Workers observability and add structured, correlated Effect logs and spans.
- Redact sensitive inputs by construction and propagate trace context when crossing the API binding.

## Capabilities

### New Capabilities

- `worker-telemetry` covers privacy-preserving operational events and service spans.

### Modified Capabilities

None.

## Impact

Alchemy Worker definitions, Effect layers, request entry points, scheduled work and service methods.
