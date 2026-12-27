# Tasks

## 1. Client lifecycle

- [x] 1.1 Add @tanstack/query-core and a Solid 2 observer helper. Test identical in-flight reads, distinct arguments, unsubscribe cleanup and independent SSR requests.
- [x] 1.2 Wire logout, expiry and account changes to cancel and clear private results. Verify a late response cannot repopulate state or appear in persistent storage.

## 2. Read and write integration

- [x] 2.1 Migrate admin and print reads using shared keys. Test route preload followed by render uses one request and print IDs never share data.
- [x] 2.2 Replace global revalidation with an explicit mutation dependency map. Test linked posting and application views, dirty drafts, failed writes and no automatic Chrome calls.
- [x] 2.3 Remove the custom Map cache and update the query guidance in AGENTS.md. Verify no remaining readers rely on the previous invalidation API and exercise an editor save and reload.

## 3. Integrated verification

- [x] 3.1 Run pnpm check on the pinned Node version and confirm formatting, lint, design checks, typechecking, the full test suite and build pass.
