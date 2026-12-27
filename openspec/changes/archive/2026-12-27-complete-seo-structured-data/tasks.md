# Tasks

## 1. Canonical entity graph

- [x] 1.1 Generate stable WebSite, Person and WebPage identifiers from SiteMeta and the typed public route table. Parse SSR output for home, curriculum and privacy to verify links, language and canonical consistency.
- [x] 1.2 Escape JSON-LD script content and verify nonce behavior with a closing-script fixture. Test navigation updates without duplicate graphs and confirm excluded pages emit none.
- [x] 1.3 Verify sitemap, production and staging robots behavior, absolute OG URL, 1200 by 630 image, icons, manifest and large-image preview across eligible routes.

## 2. Performance evidence

- [x] 2.1 Record three controlled mobile Lighthouse runs per indexable page across all four categories. Document build, throttling, cache state and the production-equivalent indexing fixture.
- [x] 2.2 Address measured shortfalls and repeat the same runs. Record medians against the 95–100 target with remaining limitations and verify route axe checks and early theme paint.

## 3. Integrated verification

- [x] 3.1 Run pnpm check on the pinned Node version and confirm formatting, lint, design checks, typechecking, the full test suite and build pass.
