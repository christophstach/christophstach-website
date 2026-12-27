# router-hydration Specification

## Purpose

Keep server-rendered controls connected to their labels and interactive after browser startup.

## Requirements

### Requirement: Stable identity

The browser SHALL hydrate the original route markup with the same generated identities as the server.

#### Scenario: First interaction

- **WHEN** a direct visit hydrates a control and its associated label
- **THEN** the same DOM nodes remain attached, generated IDs match and one click updates the control once without hydration diagnostics

#### Scenario: Lazy route

- **WHEN** a page's route chunk arrives after hydration started
- **THEN** the page's server-rendered elements remain attached and none is rendered anew

#### Scenario: Typing before hydration

- **WHEN** someone types into a server-rendered editor before it is hydrated
- **THEN** the text stays in the field and in the editor's draft

#### Scenario: Client navigation

- **WHEN** a visitor navigates away and back after hydration
- **THEN** the active route renders once with working controls

### Requirement: Request isolation

Concurrent renders MUST keep independent locations and router state.

#### Scenario: Concurrent visits

- **WHEN** two requests target different paths and query strings
- **THEN** each receives only the route and search state requested
