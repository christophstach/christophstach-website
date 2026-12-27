# Design

## Context

page-check-job.ts sequences collectors, company checks, ad texts, scoring and print measurements. The same records can be touched through manual and post-response triggers.

## Goals / Non-Goals

Coordinate all entry points per unit of work. Keep serial Chrome use and the existing deadlines. No queue infrastructure is needed.

## Decisions

Add a D1 job ledger with a unique kind, entity and input revision key. Use a conditional claim with owner generation, expiry, attempt count, next eligible time and outcome. Check ownership before each effect and fence completion writes by owner and input revision in an atomic batch. A process-local lock cannot cover multiple isolates.

Use the same key for overlapping triggers. Include due window for boards, source revision for enrichment, model and notes revision for scores, build and content revision for page checks. A deliberate rerun gets a new intent only after active work finishes. Use Effect Schedule with a maximum of two retries, backoff and jitter for transient replay-safe work. Respect remaining time, Retry-After and provider quota. Persist uncertain outcomes for review where external completion is unknowable.

## Risks / Trade-offs

- Expired leases can double-charge providers → extend leases for active work, reconcile external results where possible and never promise exactly-once external delivery. Log sanitized final failures and expire completed records only after their replay window.

## Migration Plan

Apply after Drizzle in the owning backend. Ship an additive migration first, stage duplicate and interrupted runs, then switch all triggers together. Preserve the ledger and reconcile pending claims before reverting runners.
