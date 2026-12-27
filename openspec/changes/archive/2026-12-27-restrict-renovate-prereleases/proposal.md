# Proposal

## Why

The existing update groups lack a version filter. Named test builds can become candidates alongside numbered prereleases.

## What Changes

- Limit Drizzle and Alchemy candidates to stable, numbered beta and numbered RC releases.
- Keep Cloudflare type packages independent of this filter and preserve approval and grouping policies.

## Capabilities

### New Capabilities

- `dependency-update-policy` covers eligibility of automated Drizzle and Alchemy updates.

### Modified Capabilities

None.

## Impact

renovate.json and configuration checks. Installed dependency versions remain unchanged.
