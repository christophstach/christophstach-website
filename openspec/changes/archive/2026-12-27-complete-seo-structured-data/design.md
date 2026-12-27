# Design

## Context

The public layout supplies per-path titles and noindex decisions. SiteMeta emits Person and a canonical social image. The privacy page is German and the login and Impressum pages are excluded.

## Goals / Non-Goals

Describe the existing pages and their actual language without inventing translated alternatives. Keep assets and private pages unchanged unless measured evidence requires changes.

## Decisions

Emit one safely serialized JSON-LD graph in SiteMeta with stable canonical fragment IDs for WebSite, Person and WebPage. Link publisher, isPartOf and, for profile pages, mainEntity. Reuse typed paths, existing Person fields, canonical normalization and head deduplication. Separate scripts per route could leave stale entities during navigation.

Test initial SSR and client navigation against the same route table. Measure production-like mobile Lighthouse performance, accessibility, best practices and SEO on indexable pages using three runs per page and category medians. Target 95–100 and address concrete image, font, rendering or semantic issues. Keep staging noindex and measure SEO in a controlled production-equivalent fixture.

## Risks / Trade-offs

- Script serialization can break markup → escape HTML-sensitive characters and check delivered CSP with the nonce plan. Synthetic scores vary → record environment, throttling and per-run evidence.

## Migration Plan

Coordinate with fix-cached-csp-nonces. Use normal build-key invalidation and verify both cold and warm pages. Restore prior metadata generation if structured data fails validation.
