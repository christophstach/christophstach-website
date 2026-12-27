# Tasks

## 1. Measurement and isolation

- [x] 1.1 Record three comparable focused and full runs on pinned Node with identical concurrency and cache conditions. Separate startup, setup, wall time and slowest file costs in a baseline report.
- [x] 1.2 Separate unit, integration and DOM project globs. Verify every previous test is collected once and that the unit project loads no database, DOM, browser or network fixtures.
- [x] 1.3 Add pnpm test:unit and document file, related and watch commands. Run each documented command and verify pnpm test still includes SQLite and axe coverage.

## 2. Critical journeys and gates

- [x] 2.1 Add an isolated workerd and disposable D1 browser test for anonymous redirect, local sign-in, save, reload and sign-out. Verify it runs without production credentials and cleans up state.
- [x] 2.2 Provision browser dependencies for CI, preserve full pnpm check coverage and compare collected behaviors across layers. Confirm a deliberately failed journey fails the gate.
- [x] 2.3 Repeat the three timing runs, report comparable costs and investigate material slowdowns. Verify no distinct regression or release check was removed.

## 3. Integrated verification

- [x] 3.1 Run pnpm check on the pinned Node version and confirm formatting, lint, design checks, typechecking, the full test suite and build pass.
