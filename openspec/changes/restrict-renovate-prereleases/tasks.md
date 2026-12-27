# Tasks

## 1. Release candidate filters

- [x] 1.1 Add allowedVersions matching `/^\\d+\\.\\d+\\.\\d+(?:-(?:beta|rc)\\.\\d+)?$/` in JSON source to Drizzle and a separate Alchemy-only rule. Parse renovate.json and verify @cloudflare/workers-types is excluded from that rule.
- [x] 1.2 Run configuration validation and test the decoded matcher on 1.0.0, 1.0.0-rc.5, 2.0.0-beta.88, 1.0.0-rc.5-ab785fc and a named preview. Confirm only the first three match.

## 2. Policy preservation

- [x] 2.1 Inspect effective rules for ORM, Kit, alchemy and scoped packages. Confirm release age, digest pins, grouping, dashboard approval and non-major automerge remain intact and the lockfile has no diff.

## 3. Integrated verification

- [x] 3.1 Run pnpm check on the pinned Node version and confirm formatting, lint, design checks, typechecking, the full test suite and build pass.
