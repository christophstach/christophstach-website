# Proposal

## Why

The Node project mixes small deterministic checks with SQLite integration. The most recent cached route accessibility file took about 3.8 seconds and dominates recorded file execution.

## What Changes

- Expose a documented fast unit command and keep integration and accessibility coverage in the full gate.
- Measure comparable timings and add a local admin journey covering session, persistence and sign-out.

## Capabilities

### New Capabilities

None. This change affects development tooling only.

### Modified Capabilities

None.

## Impact

Vitest projects, test fixtures, workspace scripts, CI gates and README. No product behavior changes.
