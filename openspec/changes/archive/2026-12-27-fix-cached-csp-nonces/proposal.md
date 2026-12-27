# Proposal

## Why

The edge cache stores rendered HTML together with its CSP header. Hits on the home and curriculum pages can replay the previous render’s script nonce.

## What Changes

- Keep anonymous HTML caching and issue a new matching nonce for each delivery.
- Preserve build keys, purge behavior, private bypasses and the existing PDF and data cache.

## Capabilities

### New Capabilities

- `public-html-cache` covers fresh script authorization for each cached document.

### Modified Capabilities

None.

## Impact

Web middleware, Document, edge-cache and SSR integration tests. No API payload changes.
