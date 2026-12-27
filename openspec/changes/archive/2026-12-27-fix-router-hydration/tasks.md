# Tasks

## 1. Regression coverage

- [x] 1.1 Build a shared SSR and jsdom hydration fixture around the router factory with a generated ID and interactive control. Assert stable node identity, matching labels and no diagnostics.
- [x] 1.2 Exercise concurrent server requests with distinct paths and searches and verify no cross-request state.

## 2. Router creation

- [x] 2.1 Create the browser's router as App.tsx loads, before hydrate(), and the server's per request (design.md, Diagnosis: runWithOwner(null, ...) inside App was not enough). Run the parity fixture and verify a single click changes state exactly once.
- [x] 2.2 Exercise forward and back navigation after hydration and rerun routes.a11y.test.tsx. Confirm no duplicate listeners or lost route content.

## 3. Lazy routes in a real browser

- [x] 3.1 Make the fixture's pages lazy under a Loading boundary whose chunks arrive after hydration started. Confirm the test fails with the router created inside App and passes with the fix.
- [x] 3.2 Check in `pnpm test:journey` that `/`, `/curriculum` and a directly loaded admin editor keep the server's elements. Confirm it fails without the fix.
- [x] 3.3 Check in the journey that text typed at once after opening an editor, through a plain link and through a client navigation, is kept. Confirm the plain link fails without the fix.
- [x] 3.4 Compare the client bundle and the preloads of `/` before and after: no route becomes eager.

## 4. Integrated verification

- [x] 4.1 Run pnpm check on the pinned Node version and confirm formatting, lint, design checks, typechecking, the full test suite and build pass.
