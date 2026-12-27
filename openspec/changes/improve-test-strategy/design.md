# Design

## Context

Vitest uses jsdom for TSX and Node for TS. D1 tests use node:sqlite. The cached 3.8 s axe file is historical file time only, with no comparable wall-clock baseline.

## Goals / Non-Goals

Keep fast rule tests independent of integrations and require full verification of distinct boundary failures. Avoid relying on live GitHub, AI or production data.

## Decisions

Partition by explicit project globs for pure Node rules, backend integration and jsdom. Keep cookies, date formatting, stage logic and pure score parsing in unit where dependencies allow. Put database, HTTP adapters, SSR and axe in integration. Avoid extension-only classification because D1 and pure rules both use TS.

Run a minimal local browser journey against isolated workerd and disposable D1 using existing browser tooling and local-only sign-in. Verify anonymous redirect, create or edit a disposable record, reload and sign out. Leave exhaustive combinations in cheaper tests. Record three comparable runs before and after with fixed Node, concurrency and cache conditions. Separate startup, setup, execution and wall time.

## Risks / Trade-offs

- Browser availability can destabilize CI → provision a compatible browser explicitly and isolate state per run. Keep accessibility checks in the required full gate and avoid a universal timing threshold.

## Migration Plan

Independent foundation for other changes. Introduce project filters and scripts in one revision, compare test inventory and restore previous globs if any files disappear.
