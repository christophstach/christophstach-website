# Tasks

## 1. Contracts and workspace

- [x] 1.1 Create apps/api and source-only packages/contracts with workspace scripts. Verify root typecheck, lint, test and build include them and the browser build contains no server imports.
- [x] 1.2 Inventory public URLs, auth including sign-in and callbacks, private reads, actions, PDFs and machine routes. Add a coverage check that fails for an unmapped client operation.
- [x] 1.3 Define Effect HttpApi contracts for JSON, errors, cookies, redirects and streams. Test invalid requests, invalid successes and status-specific failures on both sides.

## 2. Private backend

- [x] 2.1 Move D1 connection, schema, snapshots, generators and migrations while retaining resource identity. Verify SQL checksums and replay the upgrade fixture with the existing database name.
- [x] 2.2 Move auth, session and profile services. Test existing signed cookies, GitHub allowlisting, all Set-Cookie headers, sign-out and direct unauthorized reads and writes.
- [x] 2.3 Port CV, content, projects and print operations. Verify public data, role changes, private PDFs and immutable sent copies against fixtures.
- [x] 2.4 Port applications, cover letters, companies, postings and search settings. Run save, reload, validation and linked-deletion cases against local D1.
- [x] 2.5 Move collectors, enrichment, AI and cron execution. Verify bearer checks, origin and size policies, one schedule owner and a complete mocked scoring run.

## 3. Web integration

- [x] 3.1 Bind the private API in Alchemy, remove database and provider credentials from web and restrict API ingress. Inspect local bindings and verify required remote configuration fails early when absent.
- [x] 3.2 Forward same-origin requests and migrate loaders, session guards, admin queries and actions to contract clients. Test SSR redirects, browser failures and preserved public URL behavior.
- [x] 3.3 Verify Browser Run can reach protected print routes through the web service without recursion. Exercise build-specific cache purge after a CV edit and confirm sensitive responses are never shared.
- [x] 3.4 Update README, AGENTS.md and CI ownership paths. Review paired rollback and staged cutover instructions against local workerd smoke results, including expiration and sign-out.

## 4. Integrated verification

- [x] 4.1 Run pnpm check on the pinned Node version and confirm formatting, lint, design checks, typechecking, the full test suite and build pass.
