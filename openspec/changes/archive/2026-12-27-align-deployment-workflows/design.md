# Design

## Context

Both CI and Deploy run pnpm check on main. The deployment job currently checks the ref even for manual staging and concurrency includes the ref.

## Goals / Non-Goals

Keep one shared staging host and production gated by main. No per-branch infrastructure or automatic production promotion.

## Decisions

Make CI the PR gate. In Deploy resolve an allowlisted stage, default pushes and manual previews to staging, and reject production unless manually requested on main. Retain the full check and secret scan before deployment. Use deploy-<stage> without a ref and disable cancellation of active deploys. Per-ref groups cannot serialize shared resources.

Scope credentials to the deploy job's GitHub environment. Restrict production branches externally as well as in YAML. Permit staging branches only for authorized operators using staging-specific least-privilege tokens. Validate all required environment values before invoking Alchemy and keep production values unavailable to branch code.

## Risks / Trade-offs

- Branch code executes with staging privileges → isolate accounts or token permissions and require trusted dispatchers. Shared staging can be overwritten → identify the deployed SHA and verify that revision on staging before releasing migrations.

## Migration Plan

Verify environment settings with an authorized maintainer before enabling previews. Test the trigger matrix without deployment. Revert the workflow and restrict staging refs if environment protections are unavailable.
