# Proposal

## Why

The custom query helper only caches resolved values and invalidates every active read on writes. Overlapping route loads can duplicate work.

## What Changes

- Use TanStack Query Core with a small Solid adapter and stable argument keys.
- Deduplicate reads, scope private state to a session and invalidate affected data without discarding drafts.

## Capabilities

### New Capabilities

- `admin-query-cache` covers session-scoped caching and invalidation of signed-in reads.

### Modified Capabilities

None.

## Impact

Web query helper, admin queries, mutations, session handling, print reads and pnpm dependencies.
