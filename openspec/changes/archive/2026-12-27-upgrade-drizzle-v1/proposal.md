# Proposal

## Why

Drizzle 0.x JSON column types describe expected data without checking every stored value. Malformed nested data can reach an editor before a failure is reported.

## What Changes

- Upgrade the ORM and Kit together to compatible v1 releases and derive Effect schemas for persisted shapes.
- Decode stored JSON and computed results, retain atomic writes and prove migration continuity.

## Capabilities

### New Capabilities

- `stored-data-validation` covers validated D1 reads and migration compatibility.

### Modified Capabilities

None.

## Impact

Web database schema, server repositories, Better Auth adapter, migration tools, pnpm lockfile and deployment guidance.
