# admin-query-cache Specification

## Purpose

Share signed-in reads safely across route loads while preserving unsaved editor work.

## Requirements

### Requirement: Shared reads

Overlapping reads with equivalent arguments in one session SHALL share an in-flight result. Distinct arguments MUST remain separate.

#### Scenario: Preload and render

- **WHEN** a route preloads and renders the same CV list before the response arrives
- **THEN** one request supplies both consumers

#### Scenario: Different documents

- **WHEN** two different print IDs load concurrently
- **THEN** each receives only the requested document

### Requirement: Private lifetime

Private results MUST remain in memory and MUST NOT cross sign-out, expiry or SSR request boundaries.

#### Scenario: Late response

- **WHEN** a request resolves after sign-out or session expiry
- **THEN** no private result appears in the next session or persistent browser storage

#### Scenario: Separate SSR requests

- **WHEN** two users render concurrently
- **THEN** their private reads share no result

### Requirement: Mutation consistency

Successful writes SHALL refresh affected views and preserve unrelated drafts. Side-effecting operations MUST remain explicit.

#### Scenario: Edit succeeds

- **WHEN** an application is created from a posting
- **THEN** the application list and posting status refresh without resetting an unrelated dirty draft

#### Scenario: Save fails

- **WHEN** validation rejects a draft
- **THEN** the draft remains editable and no successful result is published

#### Scenario: Background refresh

- **WHEN** a list becomes stale
- **THEN** it cannot launch a Chrome page check or repeat a mutation
