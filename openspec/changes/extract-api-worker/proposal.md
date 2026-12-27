# Proposal

## Why

The public SSR Worker holds D1 and provider credentials. Browser-facing operations span an HTTP dispatcher and Solid server functions with no single shared contract inventory.

## What Changes

- Move backend services and scheduled work to a private API Worker reached via a service binding.
- Define browser-safe schemas, errors and typed clients for every operation while preserving existing public URLs and sessions.

## Capabilities

### New Capabilities

- `private-api` covers same-origin access to an isolated Effect API.

### Modified Capabilities

None.

## Impact

New apps/api and packages/contracts, web loaders, actions, auth, PDF printing, D1 migration path, infrastructure and CI.
