# Design

## Context

The public Worker currently owns middleware, SSR, auth, D1, browser rendering, AI and cron. Server functions dynamically import services. Browser Run revisits protected print routes and the public cache keys include the web build.

## Goals / Non-Goals

Keep SSR and same-origin links in web, including GitHub callback and frozen documents. Keep business logic and credentials in one backend. Avoid public API hostnames and duplicate database owners.

## Decisions

Create source-only packages/contracts using Effect schemas and HttpApi groups for public data, admin reads and writes, auth, collectors and documents. Model redirects, cookies, binary content and status-specific failures explicitly. Keep protocol-specific Better Auth handling behind a typed adapter. Generate an operation inventory from declared endpoints and compare it with browser links, calls and server dispatch in CI. A generic catch-all would hide contract gaps.

Move services and D1 schema to apps/api with existing logical database ID and migration history. Web forwards same-origin requests via a private service binding, preserving method, original trusted origin, query, body, session, redirects and separate Set-Cookie headers. Replace public data RPC calls with contract clients. SSR uses the binding directly. Browser code uses same-origin URLs. Schema-check both directions and strip spoofable internal headers. Authorize every privileged operation in the API, including any SSR guard lookup.

## Risks / Trade-offs

- Separate ownership is essential → bind DB, secrets, AI, Browser and the production cron only to API. Keep Cache API reads in web. Pass the server-known web build identity to the API for purge and page checks, validate against a trusted deployment identity and never trust a public override. Use the existing narrow Chrome session for print requests through the site. Validate the reentrant print route locally and on staging to catch Worker call cycles.

## Migration Plan

After request admission and Drizzle, introduce contracts, migrate backend and web in a coordinated branch, then upgrade the API before the dependent web release. Keep previous protocol compatibility through cutover. Verify one cron, no public API route and no residual secrets on web. Revert the paired release and bindings together without rolling back D1. Carry existing telemetry and job claims across the move.
