# Design

## Context

The dispatcher handles GET /auth/github, Better Auth routes, two cron aliases and collector POSTs. Solid mutations run past this dispatcher. Gmail sends one thread per request, up to 20 threads per sweep.

## Goals / Non-Goals

Keep the linked OAuth and machine flows working. Public form spam checks and email signup are outside the current product.

## Decisions

Enforce policy before dispatch in middleware, then move authoritative checks to the private API during extraction. Use Workers rate-limit bindings with independent operation keys and trusted client identity. Local counters alone cannot cover multiple isolates. Proposed starting budgets per minute per client are 10 sign-in starts, 60 other auth calls, 60 pushes, 120 browser writes and 5 cron requests. Keep machine quotas separate, including both cron aliases in one budget. Return 429 with Retry-After and a safe error code.

Reject declared oversize early and count actual stream bytes before any parser, including Better Auth and Solid requests. Proposed ceilings are 64 KiB for auth, 2 MiB for editor writes and 8 MiB for mail. Rebuild a bounded request for downstream consumers. Enforce exact trusted stage origin on unsafe browser methods. Keep GET OAuth initiation and state-verified callbacks compatible. Preserve existing bearer verification for machine clients and forbid accidental fallback to browser authorization.

## Risks / Trade-offs

- Large legitimate threads may exceed a provisional limit → measure synthetic representative batches and tune before rollout. A missing remote binding fails configuration. A failed limiter returns a safe 503.

## Migration Plan

Independent first change. Verify local and staging policy before promotion. Revert policy and bindings together if legitimate clients fail, preserving credential checks.
