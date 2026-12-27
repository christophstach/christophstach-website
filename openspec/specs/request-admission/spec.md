# request-admission Specification

## Purpose

Limit expensive public requests and distinguish authorized browser actions from machine submissions.

## Requirements

### Requirement: Request budgets

The site SHALL enforce rate limits on sign-in, public writes and machine triggers before starting expensive work.

#### Scenario: Exhausted quota

- **WHEN** a caller exceeds its configured budget
- **THEN** the site returns 429 and a retry interval without invoking the job or provider

#### Scenario: Separate budgets

- **WHEN** a collector exhausts its quota
- **THEN** an eligible sign-in remains available

### Requirement: Bounded input

Each write SHALL enforce a documented byte ceiling before parsing, including streamed requests.

#### Scenario: Oversized stream

- **WHEN** an authenticated push exceeds its limit without a declared length
- **THEN** the site stops reading, returns 413 and stores no postings

#### Scenario: Inclusive boundary

- **WHEN** a valid authorized payload is exactly at the limit
- **THEN** the endpoint accepts it under the normal rules

### Requirement: Origin and credential checks

Browser mutations MUST require the site's origin in addition to normal authorization. Machine requests MUST require their own credentials.

#### Scenario: Foreign or absent origin

- **WHEN** a browser mutation lacks a matching Origin
- **THEN** the site returns 403 without changing data

#### Scenario: OAuth navigation

- **WHEN** the owner follows the Google sign-in link and returns with valid state
- **THEN** the existing redirect and session flow succeeds

#### Scenario: Machine client

- **WHEN** a collector submits an in-budget mail without Origin
- **THEN** a valid active bearer credential permits ingestion and an invalid one yields 401
