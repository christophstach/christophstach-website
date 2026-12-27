# worker-telemetry Specification

## Purpose

Help operators correlate requests, service work and scheduled failures without disclosing private records.

## Requirements

### Requirement: Structured telemetry

Each deployed Worker SHALL emit structured events with a correlation identifier, operation, outcome and duration. Service calls MUST have named spans.

#### Scenario: Request succeeds

- **WHEN** an authenticated read completes
- **THEN** a structured completion event and service spans identify the same operation

#### Scenario: Cross-worker call

- **WHEN** a request passes to the bound backend
- **THEN** both sides share trace context and export finishes asynchronously within the request lifetime

#### Scenario: Export unavailable

- **WHEN** a telemetry destination fails
- **THEN** the application response remains unchanged

### Requirement: Sensitive data exclusion

Telemetry MUST omit credentials, cookies, personal data, raw content and provider error bodies even on failures.

#### Scenario: Provider failure

- **WHEN** a scheduled check fails with an error body containing a sample token and email
- **THEN** an error event identifies the failing stage and safe failure code without either sample appearing in logs, spans or exceptions
