# public-html-cache Specification

## Purpose

Serve cached public pages without sharing script authorization between responses.

## Requirements

### Requirement: Per-response script authorization

Each HTML delivery MUST use a fresh nonce in both its script policy and all authorized nonce-bearing elements.

#### Scenario: Warm cache

- **WHEN** two anonymous visitors request the same home or curriculum document
- **THEN** one render can serve both requests and each document's script nonces match only its own policy

#### Scenario: Untrusted content

- **WHEN** a content value contains text resembling a nonce marker
- **THEN** the value stays unchanged and no additional script receives authorization

#### Scenario: Incomplete entry

- **WHEN** a cached template lacks required authorization metadata
- **THEN** the site discards it and renders a fresh valid document

### Requirement: Cache scope

Only eligible anonymous public HTML SHALL use shared templates. Existing purge and non-HTML behavior MUST remain intact.

#### Scenario: Private request

- **WHEN** a signed-in visitor requests a cached page
- **THEN** the request bypasses shared caching

#### Scenario: Content update

- **WHEN** the public page is purged after an edit
- **THEN** the next anonymous response contains the updated content

#### Scenario: Other media

- **WHEN** the public PDF or CV JSON is served from cache
- **THEN** its bytes remain unchanged
