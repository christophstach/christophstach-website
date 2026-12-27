# dependency-update-policy Specification

## Purpose

Keep automated Drizzle and Alchemy updates on published release lines selected for the project.

## Requirements

### Requirement: Release eligibility

Automated updates of Drizzle ORM, Drizzle Kit, Alchemy and its scoped packages MUST accept only plain stable versions or numbered beta and RC versions under the existing update policy.

#### Scenario: Eligible versions

- **WHEN** the candidate versions are 1.0.0, 1.0.0-rc.5 and 2.0.0-beta.88
- **THEN** all pass the version filter subject to release age and approval rules

#### Scenario: Named builds

- **WHEN** a candidate is 1.0.0-rc.5-ab785fc or a named preview
- **THEN** it is excluded even when it sorts above an eligible release

#### Scenario: Unrelated dependencies

- **WHEN** a Cloudflare Workers types update is proposed
- **THEN** the Alchemy version filter does not apply

### Requirement: Approval policy

The existing three-day minimum age, grouped updates, pinned action digests, non-major automerge eligibility and major approval requirement SHALL remain in effect.

#### Scenario: Major update

- **WHEN** a stable major upgrade passes the version filter
- **THEN** dashboard approval is still required before opening the upgrade PR
