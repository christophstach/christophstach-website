# stored-data-validation Specification

## Purpose

Keep stored CV, application and collector records usable and prevent malformed data reaching editors.

## Requirements

### Requirement: Validated persisted values

Stored JSON and computed values MUST pass their domain schemas before use. Unexpected invalid data SHALL produce a safe typed failure without overwriting the record.

#### Scenario: Malformed contact

- **WHEN** an application contains valid JSON with an invalid nested contact
- **THEN** the read reports a data error without returning contact contents or changing the row

#### Scenario: Legacy values

- **WHEN** an older valid CV with optional fields and a frozen sent copy is opened
- **THEN** the same selections and historical content remain readable

### Requirement: Compatible database changes

The database SHALL preserve applied history, authentication data and business invariants during upgrades.

#### Scenario: Upgrade from baseline

- **WHEN** a populated database receives outstanding migrations
- **THEN** the running release can still read its records and the new release preserves session and CV identities

#### Scenario: Atomic failure

- **WHEN** a CV replacement fails on one invalid pick
- **THEN** the original CV and all original picks remain intact

#### Scenario: Fresh database

- **WHEN** the full migration chain runs on an empty database
- **THEN** schema constraints, seed content and authentication tables are available
