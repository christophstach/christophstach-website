# public-page-metadata Specification

## Purpose

Give crawlers a consistent description of the site, its owner and each indexable public page.

## Requirements

### Requirement: Linked public entities

Each indexable page SHALL describe the site, its owner and the current page with stable absolute identifiers and a canonical URL consistent with its social metadata.

#### Scenario: Curriculum

- **WHEN** the curriculum is read from the initial HTML
- **THEN** its page links to the same site and person as the home page and uses its own canonical URL

#### Scenario: Client navigation

- **WHEN** a visitor navigates from home to the privacy page
- **THEN** only the current page metadata remains and its language matches its content

#### Scenario: Social preview

- **WHEN** a crawler retrieves an indexable page
- **THEN** the large-image card uses an absolute URL for a 1200 by 630 image

### Requirement: Indexing boundaries

Private and explicitly excluded pages MUST retain their indexing exclusions and omit promotional structured data. Non-production hosts MUST retain crawler restrictions.

#### Scenario: Excluded page

- **WHEN** a visitor opens login or the legal notice
- **THEN** the page remains noindex without a public entity graph

#### Scenario: Staging

- **WHEN** a crawler requests the preview site
- **THEN** the noindex header and robots exclusion remain in effect
