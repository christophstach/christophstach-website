# Tasks

## 1. Trigger and authorization rules

- [x] 1.1 Keep CI on pull requests and gate main pushes in Deploy. Test the event matrix for PRs, pushes, manual staging on branches and denied production outside main.
- [x] 1.2 Set concurrency to deploy-<stage> without a ref. Verify different staging refs resolve to one group and production resolves separately.
- [x] 1.3 Keep pnpm check and secret scanning before deployment. Test missing inputs and malformed configuration produce explicit failures without calling Alchemy.

## 2. Environment separation

- [x] 2.1 Document branch permissions, staging and production token scope, shared preview semantics and migration promotion. Verify only the deploy job references environment credentials.
- [x] 2.2 Check environment protections with authorized read-only access or record the external verification required before enabling branch previews. Validate workflow syntax and the stage matrix without deploying.

## 3. Integrated verification

- [x] 3.1 Run pnpm check on the pinned Node version and confirm formatting, lint, design checks, typechecking, the full test suite and build pass.
