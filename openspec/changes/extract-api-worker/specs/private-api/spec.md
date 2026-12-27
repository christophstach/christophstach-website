# Spec Delta

## Purpose

Keep account data and provider credentials isolated while preserving the site's same-origin interfaces.

## ADDED Requirements

### Requirement: Private service access

Only the private backend SHALL have database and provider credentials. Every privileged operation MUST authorize its caller independently.

#### Scenario: Direct access

- **WHEN** a deployment exposes the public site
- **THEN** the backend has no public route and the site has no database, AI, browser or provider secret bindings

#### Scenario: Unauthenticated call

- **WHEN** an anonymous caller accesses a private document directly through the site
- **THEN** the API denies access without returning document bytes

#### Scenario: Machine authorization

- **WHEN** a collector credential is presented for an admin operation
- **THEN** it grants no admin access

### Requirement: Contract completeness

Each browser-facing operation including sign-in MUST have a shared request, result and failure contract. Both ends SHALL validate applicable data.

#### Scenario: Invalid payload

- **WHEN** a mutation contains invalid fields
- **THEN** the caller receives a typed validation error and no write occurs

#### Scenario: Invalid response

- **WHEN** a successful data response violates its schema
- **THEN** the client reports a controlled error and keeps the response out of its cache

#### Scenario: Unknown operation

- **WHEN** a new browser operation has no contract
- **THEN** the completeness check fails

### Requirement: Public compatibility

The site SHALL preserve its public origin, paths, response formats, cookies and document access rules across the move.

#### Scenario: Sign-in continuity

- **WHEN** the provider returns to the existing GitHub callback
- **THEN** the redirect and every session cookie reach the browser and authenticated SSR succeeds

#### Scenario: Existing session

- **WHEN** the owner opens an editor with a valid pre-migration session
- **THEN** the session remains valid and a saved edit survives reload

#### Scenario: PDF and cache

- **WHEN** a public CV edit is published
- **THEN** affected pages and downloads refresh while private and frozen copies stay protected

#### Scenario: Scheduled rendering

- **WHEN** the production schedule requests a private page check
- **THEN** one authorized job can render the page without granting a public session
