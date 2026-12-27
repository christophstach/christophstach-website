# background-jobs Specification

## Purpose

Coordinate scheduled, immediate and manual processing so retries preserve completed work.

## Requirements

### Requirement: Exclusive execution

Each logical operation MUST have one active owner and a durable outcome checked before side effects.

#### Scenario: Racing triggers

- **WHEN** cron and immediate scoring select the same posting revision
- **THEN** only one owns the attempt and a completed score suppresses duplicate work

#### Scenario: Changed input

- **WHEN** the model or search notes change
- **THEN** a new revision can be scored without an older attempt overwriting it

#### Scenario: Interrupted attempt

- **WHEN** an owner disappears before a safe operation completes
- **THEN** another run can reclaim expired work and stale completion is rejected

#### Scenario: Ambiguous outcome

- **WHEN** an external side effect may have completed and cannot be deduplicated
- **THEN** the system records the uncertainty and prevents blind replay

### Requirement: Bounded failure handling

Retries SHALL be limited to transient failures within the job budget. Final failures MUST be observable without exposing personal data.

#### Scenario: Retry succeeds

- **WHEN** a transient read fails then succeeds within its retry allowance
- **THEN** the run records one completed result after backoff

#### Scenario: Budget exhausted

- **WHEN** the remaining time cannot accommodate another attempt
- **THEN** unstarted work remains eligible for a later run

#### Scenario: Quota exhausted

- **WHEN** the AI provider reports exhausted quota
- **THEN** scoring stops for that run and records a sanitized failure without retrying immediately
