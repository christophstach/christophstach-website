# Tasks

## 1. Delivery and template handling

- [x] 1.1 Add a two-request home and curriculum cache fixture to edge-cache.test.ts. Demonstrate the current nonce reuse while checking render count and policy/body agreement.
- [x] 1.2 Move security handling around cache lookup and introduce versioned template metadata. Verify hit, miss, bypass and malformed entry paths issue fresh matching nonces.
- [x] 1.3 Implement HTML-aware replacement and strip template metadata and invalid validators. Assert hostile marker text stays inert and nonmatching attributes remain untouched.

## 2. Rendering and invalidation

- [x] 2.1 Exercise the theme bootstrap, Solid hydration and head scripts on warm HTML in workerd. Verify working interactions and no blocked authorized scripts.
- [x] 2.2 Extend cache tests for build changes, edit purges, session bypass, private responses and unchanged PDF, JSON and sitemap bytes. Document the template format and verify purge key parity.

## 3. Integrated verification

- [x] 3.1 Run pnpm check on the pinned Node version and confirm formatting, lint, design checks, typechecking, the full test suite and build pass.
