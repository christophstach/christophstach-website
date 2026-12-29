# public-profile Specification

## ADDED Requirements

### Requirement: Career at a glance

The home page's introduction SHALL show every job and degree of the website CV on one time axis, each with its title, its employer or school and its dates, and MUST mark the current job.

#### Scenario: Scanning

- **WHEN** a visitor opens the home page on a desktop
- **THEN** they see without scrolling how long each job and degree lasted, which overlapped and which job is current

#### Scenario: Screen reader

- **WHEN** a screen reader reads the career
- **THEN** each entry is a list item with its title, employer or school, start and end

#### Scenario: Website CV changes

- **WHEN** the owner saves the website CV or gives its role to another CV
- **THEN** the cached home page is renewed along with the curriculum
