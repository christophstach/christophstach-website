# Design

## Context

The current Map stores resolved values by serialized arguments. adminAction calls revalidateAll on success and useDraft protects editor state. Print checks invoke Chrome and must remain explicit.

## Goals / Non-Goals

Keep Solid 2 reactivity, SSR isolation and draft behavior. Exclude persisted caches, automatic write retries and public edge caching.

## Decisions

Create a browser-session QueryClient and a small Solid adapter over QueryObserver. Use deterministic keys for resource, parameters and session generation. Ensure observer cleanup on disposal. Keep SSR reads request-local. Query Core owns promises and values so a second Map cannot diverge.

Map successful actions to affected keys including derived counts and linked records. Use the same key factory for preload and render. Cancel and clear on logout, expiry or identity change and discard late results from previous generations. Keep mutations and page checks outside automatic refetch. Broad invalidation would rerun unrelated active reads.

## Risks / Trade-offs

- Missed dependencies can leave stale badges → cover linked entities, especially application creation from postings and CV edits affecting print status. Keep structural equality checks in useDraft.

## Migration Plan

Prefer after API contracts stabilize. Cut over all readers and mutations together, then remove lib/query.ts cache internals. Revert the adapter and its consumers as one release.
