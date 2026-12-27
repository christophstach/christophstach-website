# Tasks

## 1. Dependency and migration continuity

- [x] 1.1 Record baseline migration checksums and timings. Add fresh and populated database fixtures using the complete SQL chain and verify roles, sessions, sent copies and pick ordering.
- [x] 1.2 Select compatible numbered Drizzle v1 releases and update Kit, driver, Better Auth mapping and lockfile. Verify a frozen install and typecheck without peer conflicts.
- [x] 1.3 Adapt db-generate.ts and snapshot handling on a temporary database. Verify unchanged historical SQL, no meta folder in migrations and no unexplained schema diff.

## 2. Runtime boundaries

- [x] 2.1 Derive row schemas and validate CV picks, layout, bullets, links and skill arrays. Test valid historical values and malformed nested rows without destructive fallback.
- [x] 2.2 Decode applications, sent copies, boards, companies and score JSON. Test invalid contact and provider data yield sanitized errors and valid optional fields round-trip.
- [x] 2.3 Replace hardcoded query identifiers where possible and decode computed output. Exercise rollback of a failed CV batch and verify existing CHECK constraints and cascades.

## 3. Release safeguards

- [x] 3.1 Document additive staging-first migrations, delayed removals and Time Travel recovery. Rehearse forward migration and prior-version reads on disposable D1 and record comparable timings.

## 4. Integrated verification

- [x] 4.1 Run pnpm check on the pinned Node version and confirm formatting, lint, design checks, typechecking, the full test suite and build pass.
