# Proposal

## Why

The deploy job requires main for both stages and includes the branch in its concurrency group. This blocks branch previews and would allow different refs to overlap on staging.

## What Changes

- Allow manual staging from authorized branches, keep production manual and restricted to main, and serialize by target stage.
- Retain checks before deployment, separate tokens and remove redundant push checks.

## Capabilities

### New Capabilities

- `deployment-stages` covers branch staging previews and serialized deployment per environment.

### Modified Capabilities

None.

## Impact

GitHub workflows, environment configuration and deployment documentation. Staging remains a shared environment.
