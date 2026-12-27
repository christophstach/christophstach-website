# Design

## Context

The middleware order places edgeCache outside securityHeaders. The Cache API saves the completed header and body, so cache hits skip nonce generation.

## Goals / Non-Goals

Preserve build-scoped caching for anonymous GETs and early theme execution. Keep static headers and PDF bytes outside rewriting.

## Decisions

Put response security handling around cache lookup. Generate a fresh delivery nonce for every HTML request. Store only a private template with a separate random render nonce recorded in internal cache metadata. Use an HTML-aware transform to replace only attributes matching the recorded render nonce on authorized elements. Global string replacement could mutate user content or authorize injected markup.

Build CSP from the delivery nonce after transformation on hits and misses. Strip internal headers, stale validators, encoding and length metadata after rewriting. Verify Solid bootstrap, inline theme and dynamically inserted scripts inherit the delivered nonce. Retain the existing non-HTML cache path. Ineligible HTML renders directly with its request nonce.

## Risks / Trade-offs

- Old entries or transform failures → evict incomplete templates and render fresh. Buffer the bounded public HTML before delivery if necessary to fail safely. Never return the stored nonce or cache a delivered response downstream.

## Migration Plan

Independent of API work. Version the template format with the build and keep purge keys in sync. On regression bypass HTML caching and keep fresh SSR.
