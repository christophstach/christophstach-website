# Tasks

## 1. Lint policy

- [x] 1.1 Copy both skill lint files and wire the root JSON extension into the effective oxlint config. Verify printed rules retain Effect presets, JSX checks and all stack errors.
- [x] 1.2 Run positive and negative fixtures for raw D1, typed SQL, assertions, unsafe any and test-only database use. Verify CLI and staged hooks load the same rules.

## 2. Existing findings

- [x] 2.1 Replace the readonly assertion in seo.tsx with contextual typing and verify metadata types with pnpm typecheck.
- [x] 2.2 Split or remove the combined suppression in lib/admin/draft.ts. Audit all remaining disables for one named rule and reason, then run pnpm lint with no warnings.

## 3. Integrated verification

- [x] 3.1 Run pnpm check on the pinned Node version and confirm formatting, lint, design checks, typechecking, the full test suite and build pass.
