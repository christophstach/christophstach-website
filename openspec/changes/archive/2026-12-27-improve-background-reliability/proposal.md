# Proposal

## Why

The cron pipeline and on-demand processing can select the same due work. Existing timestamps and posting uniqueness do not coordinate concurrent attempts.

## What Changes

- Persist per-operation claims and outcomes, with recovery after interrupted work.
- Bound retries by the existing time budget and report terminal failures without disclosing job content.

## Capabilities

### New Capabilities

- `background-jobs` covers duplicate suppression and recovery for scheduled and immediate work.

### Modified Capabilities

None.

## Impact

D1 migration, scheduled-page-checks, page-check-job, collector, enrichment, AI and document services.
