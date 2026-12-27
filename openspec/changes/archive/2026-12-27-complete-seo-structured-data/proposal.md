# Proposal

## Why

SiteMeta emits a Person and social previews but does not describe the site and individual pages as linked entities. Current Lighthouse scores are unknown.

## What Changes

- Link WebSite, WebPage and Person data to canonical URLs for eligible public pages.
- Preserve noindex decisions and social assets, measure all four Lighthouse categories and address verified shortfalls.

## Capabilities

### New Capabilities

- `public-page-metadata` covers linked site, person and page metadata for indexable routes.

### Modified Capabilities

None.

## Impact

SiteMeta, public route metadata, public assets and performance verification. No change to public CV content.
