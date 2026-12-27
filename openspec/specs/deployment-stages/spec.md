# deployment-stages Specification

## Purpose

Allow authorized branch previews on shared staging while keeping production restricted to verified main revisions.

## Requirements

### Requirement: Stage eligibility

Pull requests SHALL run checks without deployment. A push to main SHALL verify and deploy staging. Manual staging MUST support authorized branches and production MUST require manual selection on main.

#### Scenario: Preview

- **WHEN** an authorized operator selects staging on a feature branch and checks pass
- **THEN** only staging credentials are available to the deployment

#### Scenario: Invalid production ref

- **WHEN** production is requested from a feature branch
- **THEN** no production credentials are released and no deploy runs

#### Scenario: Failed gate

- **WHEN** checks or required configuration fail
- **THEN** deployment stops before changing remote resources

#### Scenario: Release

- **WHEN** an authorized operator selects production from verified main
- **THEN** only the production environment supplies deployment credentials

### Requirement: Shared stage serialization

Deployments targeting the same stage MUST share one concurrency group across refs.

#### Scenario: Two previews

- **WHEN** different branches target staging concurrently
- **THEN** at most one staging deployment runs at a time without cancelling an active deployment
