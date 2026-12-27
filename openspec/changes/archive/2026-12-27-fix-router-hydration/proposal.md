# Proposal

## Why

App.tsx constructs the browser router while the page hydrates. Routes that hydrate later, once their chunk is there, then see a router without matches: the server's whole body is replaced, with what was typed into it. The route accessibility suite mounts fresh trees and cannot detect hydration key divergence.

## What Changes

- Create the browser singleton before hydration, outside any reactive owner, and retain request-local server routers.
- Exercise real hydration of lazy routes, generated IDs and a live interaction on the same DOM, in jsdom and in the browser journey.

## Capabilities

### New Capabilities

- `router-hydration` covers sSR and browser identity parity during router startup.

### Modified Capabilities

None.

## Impact

Web App.tsx, router startup and Vitest integration fixtures. URLs and rendering mode stay unchanged.
