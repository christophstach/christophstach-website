# Tasks

## 1. Job claims

- [x] 1.1 Add a named-constraint ledger migration with unique work keys, ownership, expiry and outcomes. Replay the migration and race two local claims to verify a single winner.
- [x] 1.2 Define revision keys for each operation and test overlap, changed inputs, manual reruns and stale-owner completion using a fixed clock.

## 2. Execution and recovery

- [x] 2.1 Guard cron and immediate work before each effect and fence results in atomic batches. Inject interruption around a write and verify safe recovery and uncertain external outcomes.
- [x] 2.2 Apply bounded Schedule backoff and timeouts to replay-safe calls. Test transient success, quota exhaustion, Retry-After, hard deadline and deferred work with a controlled clock.
- [x] 2.3 Record sanitized final failures and document reclamation, retention and reconciliation. Verify repeated triggers skip completed work and preserve serial browser use.

## 3. Integrated verification

- [x] 3.1 Run pnpm check on the pinned Node version and confirm formatting, lint, design checks, typechecking, the full test suite and build pass.
