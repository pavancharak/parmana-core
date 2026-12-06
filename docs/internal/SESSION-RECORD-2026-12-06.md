# Session record, 2026-12-06: philosophy, gap verification, and outcome recovery

- **Branch:** `claude/keen-davinci-a2fpkd`, pushed to `origin`, head `7a0d544`.
- **Base:** `origin/main` at `c260f03`.
- **Scope:** the architecture statement, verification of the register's fixed gaps against `main`, and the outcome-recovery work for gap G-125 (Parts 1 to 3).

This record lists every change, what was checked and how, and what is still open. It is the reference for the register entries it cites.

## 1. Commits

| Commit    | What                                                                                                                                                                             |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dc454ab` | Adds `docs/internal/positioning/PHILOSOPHY-AND-ARCHITECTURE.md`, a corrected statement of the architecture with limits. Records the G-100 to G-114 verification in the register. |
| `49f4b54` | G-125 Part 2: the production HTTP adapter sends `Idempotency-Key`. G-125 Part 3: the reconciler module.                                                                          |
| `bcf0f34` | G-125 Part 3, completed: each in-flight row records its connector; the reconciler runs on a timer; per-connector routing. Migration `20261206120000`.                            |
| `191d53d` | Register records the G-102 and G-107 results.                                                                                                                                    |
| `7a0d544` | Register records that the G-111 helper and its fix branch are not in any checkout or remote branch available here.                                                               |

All commits are signed with the repository's SSH key and carry `Signed-off-by`.

## 2. Verification of fixed gaps against `main`

Each fix recorded in the register as "fixed on a branch that is no longer in the repository" was checked by reading `origin/main`. The original commit `ddb6009` is not in this clone, so the check is by behaviour in the code.

| Gap   | Result                                              | Evidence                                                                                                                                                                    |
| ----- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G-100 | On `main`                                           | `packages/api/src/bootstrap/readConnectorBaseUrl.ts` and its test                                                                                                           |
| G-101 | Partly                                              | `typescript/src/config/assertSafeEndpoint.ts` enforces https. Key redaction and path encoding not checked                                                                   |
| G-102 | Confirmed for `/ready`                              | `packages/api/src/routes/ready.ts` logs the database error and returns "storage unavailable". Other G-102 items not checked                                                 |
| G-103 | On `main`                                           | `ExecutionGateway.ts` `decisionApproved`; `RuntimeEngine.ts` signs `APPROVED`                                                                                               |
| G-104 | On `main`                                           | `createExecutionControl.ts` wires `verifyRelease`; `createReleaseVerifier.ts`                                                                                               |
| G-105 | Partly                                              | `PARMANA_ALLOW_UNGOVERNED_POLICY` present; the policy-governance check not read                                                                                             |
| G-106 | Partly                                              | `PolicyChangeApprovalService.ts` throws `PolicyVersionImmutableError`; the repository save path not read                                                                    |
| G-107 | Not verifiable here                                 | The `hubspot-deal-update` policy is not in this repository. Left as the owner's choice (see section 6)                                                                      |
| G-108 | On `main`, optional anchor                          | `packages/crypto/src/CallerAuditChainVerifier.ts`. Tail truncation needs an external anchor                                                                                 |
| G-109 | Partly                                              | `createCallerAuthenticator.ts` refuses `PARMANA_AUTH_DISABLED` outside local mode                                                                                           |
| G-110 | On `main`                                           | `createAuthorizationRevocationList.ts` reads `revoked-authorizations.json` on each check                                                                                    |
| G-111 | Containment on `main`; the self-approval fix is not | `verifierKeyId.ts` scopes the verifier key to `hubspot:deal-fetch`. The helper and its fix branch are not in any available tree. Left as the owner's choice (see section 6) |
| G-112 | Partly                                              | `packages/shared/src/config/Config.ts` imports dotenv                                                                                                                       |
| G-113 | On `main`                                           | `executionGatewaySignalStateVerifier.ts` throws until bound                                                                                                                 |
| G-114 | On `main`                                           | `GatewayConnectorRegistry.ts` refuses `legacyInsecure` outside tests                                                                                                        |

Existing test coverage for the G-111 containment: `packages/execution-gateway/tests/unit/enforcement-invariants.test.ts` and `packages/api/tests/integration/production-gateway.integration.test.ts`.

## 3. Outcome recovery (G-125)

### Part 1 (before this session)

Each authorization's nonce has a row in `execution_outcomes`, with status `in_flight`, `completed` or `failed`. A retry after a lost response is answered from the row, or refused with `OUTCOME_UNKNOWN`. It is never run a second time.

### Part 2: idempotency key

- `packages/execution-gateway/src/connector-execution/GatewayHttpAdapter.ts` sends `Idempotency-Key` set to `context.release.authorizationId`.
- The header is set after the configured headers, so configuration cannot remove it.
- It is sent only when there is a governed release.
- Tests: `packages/execution-gateway/tests/unit/http-connector.test.ts`.

**Limit.** The receiving system must honour the header for it to prevent a second effect. The gateway cannot make a provider deduplicate.

### Part 3: reconciliation

**Migration** `supabase/migrations/20261206120000_execution_outcome_connector.sql`:

- adds a nullable `connector_id` to `execution_outcomes`;
- adds a partial index on `expires_at` for `in_flight` rows.
- It is additive and rewrites no rows. It was applied to a local PostgreSQL 16 with `docker/local/migrate.sh`.

**Recording the connector.** `ExecutionGateway.ts` computes the connector through the existing execution-control route, before the in-flight row is created (`routedConnectorId`). If routing fails, the row is written without a connector and no error is raised.

**Reconciler** `packages/execution-gateway/src/outcome-reconciler.ts`:

- considers only in-flight rows whose authorization has expired;
- routes each row to the resolver registered for its connector;
- records a row as `completed` or `failed` only when the resolver proves the outcome;
- leaves every other row `in_flight` and reports it as unresolved;
- never re-executes an action;
- isolates errors, so one failing row does not stop the run.

**Scheduler** `packages/api/src/bootstrap/startOutcomeReconciler.ts`, started from `packages/api/src/startServer.ts` and cleared on shutdown.

**Resolver registry** `packages/api/src/bootstrap/createOutcomeResolvers.ts` is empty on purpose. See section 5.

## 4. Operating the reconciler

### Configuration

| Variable                            | Default | Meaning                                                                                                                        |
| ----------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `PARMANA_OUTCOME_RECONCILE_SECONDS` | `300`   | How often the reconciler runs. `0` turns it off. Otherwise a whole number from `30` to `86400`. Any other value stops startup. |

### What it logs

| Event                          | Level | When                               | Content                                                                   |
| ------------------------------ | ----- | ---------------------------------- | ------------------------------------------------------------------------- |
| `outcome_reconcile_unresolved` | warn  | a run finds rows it cannot settle  | count, nonces (at most 50), whether the list was truncated, connector ids |
| `outcome_reconcile_settled`    | info  | a run settles rows                 | counts of completed and failed rows                                       |
| `outcome_reconcile_errors`     | error | a row's resolution or write failed | count, nonces                                                             |

Nonces are opaque single-use tokens, not personal data.

### What a person should do on an unresolved row

1. Find the business transaction for the nonce in the connector's own system.
2. If the action happened, the outcome is confirmed by hand. If it did not, the authorization is refused and the business transaction is retried through a new authorization.
3. Nothing in Parmana changes automatically at this stage, so the row remains `in_flight` until a resolver exists for its connector.

### Adding a resolver (for a connector owner)

1. Implement `StuckOutcomeResolver` for the connector: `resolve(stuck)` returns `completed` with the result, `failed` with a reason, or `unresolved`.
2. Return `unresolved` unless the provider confirms the outcome. Never guess, and never repeat the action.
3. Register it in `createOutcomeResolvers.ts` under the same connector id that the execution-control route returns.
4. Add tests covering a confirmed completion, a confirmed non-execution, and a provider error.

### Multiple instances

Each API instance runs its own reconciler. Two instances can try to settle the same row. The second write is refused by the store and reported as an error. This is safe but noisy. A single-runner lock is the permanent fix if that noise matters.

## 5. Tests

| Suite                                                                | Result                                          |
| -------------------------------------------------------------------- | ----------------------------------------------- |
| `packages/execution-gateway` (full)                                  | 267 passed                                      |
| `packages/storage` and `packages/execution-gateway` (full, last run) | 535 passed                                      |
| Outcome-store suites (pglite, Postgres, bootstrap)                   | 18 passed                                       |
| Reconciler and HTTP adapter tests                                    | passed                                          |
| Schedule configuration tests                                         | passed                                          |
| Full preflight on push (`bcf0f34` and later)                         | 4893 passed, 1 expected fail, 1 skipped, 2 todo |

Lint and typecheck were clean on each commit.

## 6. Open items

| Item                                            | Status                                                                          | Who decides                            |
| ----------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------- |
| Provider lookups (resolvers) for each connector | Not built. Needs each provider's lookup API                                     | Connector owners                       |
| G-111, HubSpot self-approval helper             | Containment on `main`. The helper and fix branch are not in any available tree  | Owner. HubSpot is out of scope for now |
| G-107, HubSpot policy-hash binding              | Not verifiable here. The policy is not in this repository                       | Owner. HubSpot is out of scope for now |
| Single-runner lock for the reconciler           | Not built. Needed only if duplicate-run noise matters                           | Owner                                  |
| Alert recipient for unresolved rows             | Log only, as decided                                                            | Owner, when escalation is wanted       |
| G-101, G-105, G-106, G-109, G-112               | Partly verified. Remaining items not read                                       | Next verification pass                 |
| G-102 (other items), G-101 (key redaction)      | Not checked                                                                     | Next verification pass                 |
| G-128, G-129, G-141 and other scope limits      | Unchanged. See the threat model and `PHILOSOPHY-AND-ARCHITECTURE.md`, section 6 | Owner                                  |

## 7. Where things are recorded

- Architecture and its limits: `docs/internal/positioning/PHILOSOPHY-AND-ARCHITECTURE.md`.
- Per-gap status and dated verification entries: `docs/internal/VERIFICATION-GAPS.md`, including entries titled "Verification of G-100 to G-114 against main", "G-125 Parts 2 and 3", "G-125 Part 3, scheduled reconciliation", "G-102 and G-107 checked against main", and "G-111 status".
- This record: `docs/internal/SESSION-RECORD-2026-12-06.md`.
