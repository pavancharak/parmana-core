# Parmana Full-System Acceptance Test (FSAT): plan and current coverage

Status: planning. No FSAT harness exists yet. The statuses below are what the repositories already show, not results from a run of the full journey. Nothing here is reported as PASS for the whole system.

## Purpose

Show that the three repositories work together as one system:

1. **Parmana Core** makes the correct authorization decision.
2. **Parmana Executor** executes only what Core authorized, exactly as approved.
3. **Parmana Verifier** proves independently what happened.

A permitted action must succeed. An unauthorized, modified or replayed action must fail. A completed action must produce evidence that verifies without trusting Parmana.

## Status vocabulary

- **PASS:** run end to end on the full journey, with the expected result observed.
- **FAIL:** run, and the result was wrong.
- **NOT TESTED:** no run on the full journey yet.
- **BLOCKED:** cannot run here, with the reason.
- **INCONCLUSIVE:** ran, but the result cannot be read as pass or fail.

## The 15 acceptance tests

Coverage columns describe what exists today. "Unit" means tests in one repository only. "In-process example" means `examples/04-verified-execution` in parmana-core, which runs Core and the execution endpoint in one process, with a fake provider.

| #   | Test                               | Existing coverage                                                                                                      | FSAT status |
| --- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------- |
| 01  | Valid authorized refund            | In-process example 04 (valid envelope accepted). Not through Executor and Verifier together.                           | NOT TESTED  |
| 02  | Refund above permitted limit       | Unit tests in core (authority grant limits). Not end to end.                                                           | NOT TESTED  |
| 03  | Amount changed after authorization | In-process example 04 (modified authorization rejected at the Gateway). Not through Verifier.                          | NOT TESTED  |
| 04  | Vendor changed after authorization | Unit tests (target and parameters are bound in the authorization). Not end to end.                                     | NOT TESTED  |
| 05  | Replay the same authorization      | In-process example 04 (replayed envelope returns 403). Executor replay tests exist in executor `tests/`.               | NOT TESTED  |
| 06  | Expired authorization              | Unit tests in core and executor (expiry checks).                                                                       | NOT TESTED  |
| 07  | Revoked authority                  | Unit tests in core (revoked grant is refused, #1164).                                                                  | NOT TESTED  |
| 08  | Invalid signature                  | In-process example 04 (tampered payload returns 403). Verifier signature tests exist.                                  | NOT TESTED  |
| 09  | Wrong audience                     | Unit tests in core and executor (audience checks).                                                                     | NOT TESTED  |
| 10  | Policy hash changed                | Unit tests in core (policy content hash).                                                                              | NOT TESTED  |
| 11  | Concurrent duplicate requests      | Unit tests in core and executor (release ledger claims).                                                               | NOT TESTED  |
| 12  | Executor restart                   | Partial: one unit test file. No restart test on the journey.                                                           | NOT TESTED  |
| 13  | Provider timeout                   | Unit tests: an ambiguous failure is recorded as unknown (#1179, executor #21).                                         | NOT TESTED  |
| 14  | Tamper with evidence               | Verifier tests: whole signed records, tampering breaks the signature (verifier #71). Not on a record from the journey. | NOT TESTED  |
| 15  | Independent verification           | Verifier tests on records built in tests. No record from a real run has been verified independently.                   | NOT TESTED  |

## What is already true (not a system claim)

- Core's in-process example 04 runs valid, replayed, tampered, unauthenticated and modified-after-authorization cases, and their expected answers are stated in its output. That is one process with a fake provider, not the three repositories together.
- Each repository's unit tests pass. Those results do not show the system works together.

## Stages (from the recommendation)

- **Stage A, fake provider:** run the full journey Core, then Executor, then Verifier, with a fake provider, and mark tests 01 to 15 on that journey.
- **Stage B, Razorpay test mode:** the provider receives the approved refund. Credentials entered by the owner at a secure prompt. Test mode only.
- **Stage C, provider-side check:** retrieve the refund from Razorpay and compare it with Parmana's evidence.
- **Stage D, failures:** timeouts, duplicate requests, restarts, reconciliation.
- **Stage E, real money:** only after A to D pass, and only with the owner's decision.

Stage A is the first step. Nothing in Stage B or later may run until the owner approves it.

## Master command (proposed)

`npm run parmana:full-check` in parmana-core, orchestrating the three repositories. It would write a report with PASS, FAIL, NOT TESTED, BLOCKED and INCONCLUSIVE for each test. It must not report the system as validated while any critical test is NOT TESTED or INCONCLUSIVE.

## Not in scope of this plan

- Live money movement.
- Production infrastructure checks (database durability, multi-instance, key custody, kill switch). These are listed in the recommendation and need their own plan.
- Any change to the frozen cryptographic core.

## Decisions

The owner approved the recommended approach ("best long term permanent fix"). Recorded as:

1. Stage A is the first step. Approved.
2. The harness lives in parmana-core, in `scripts/fsat/`, and runs the sibling repositories from their own checkouts (set by `FSAT_EXECUTOR_DIR` and `FSAT_VERIFIER_DIR`).
3. The report is written as a run artefact (`fsat-report.json`). It is not committed.

## What exists now

`npm run parmana:full-check` (`scripts/fsat/full-check.mjs`) runs the build and unit checks in the three repositories, and reports each journey test as NOT TESTED. Statuses come from real exit codes: PASS, FAIL, BLOCKED (repository missing). The journey itself (Stage A) is not built yet.

## Stage A status (first run, 2027-01-02)

`npm run parmana:full-check` now runs the journey level. It runs two existing suites and maps each result to an FSAT test:

- core example 04 through `scripts/run-examples.ts` (scenarios 1, 2, 3 and 5), on core `main`;
- the executor's `tests/e2e-parmana-core.test.ts` (4 cases, against core's `HttpExecutionSystem` and `AuthorizationSigner`).

| Test                                  | Status     | Evidence                                                                                 |
| ------------------------------------- | ---------- | ---------------------------------------------------------------------------------------- |
| 01 Valid authorized refund            | PASS       | core scenario 1 (HTTP 200); executor approved action runs                                |
| 03 Amount changed after authorization | PASS       | core scenario 5 (rejected at the Gateway); executor changed parameters refused           |
| 05 Replay the same authorization      | PASS       | core scenario 2 (HTTP 403); executor second use refused                                  |
| 08 Invalid signature                  | PASS       | core scenario 3 (tampered payload, HTTP 403). Checked in core only, not at the executor. |
| 14, 15                                | NOT TESTED | verifier evidence is on records built in tests, not on a record from a run               |
| 02, 04, 06, 07, 09, 10, 11, 12, 13    | NOT TESTED | unit tests only, or not covered on the journey                                           |

Limits of this run:

- It is not one refund through all three repositories. Each result comes from a separate suite.
- The executor's e2e runs against core's built packages, through `vitest.core.config.mjs` in parmana-executor (`PARMANA_CORE_DIR`). Before that change it used the published 5.0.0 `execution-system`, because core's 6.0.10 was never published. The config checks that the aliases took effect.
- Running `examples/04-verified-execution/run.ts` directly fails. It needs the examples runner's test key registry.
- Test 08 at the executor is not checked. Test 12 needs a restart.

Next: one refund through the executor service started as a process, with core's runtime calling it, and the verifier reading the resulting record.

## Stage A journey (one refund, separate processes)

`scripts/fsat/stage-a-refund-journey.mjs` runs one refund through:

- core's `GatewayExternalAdapter`, which signs each release and runs its own URL and address checks;
- the executor as a separate process (`dist/main.js`), with release-only mode, a pinned key, and its Razorpay refund connector;
- a local TLS front end in front of the executor;
- a fake Razorpay over local TLS.

The seam, and only the seam:

- The adapter's transport connects to the local front end, not to the public address it resolved. The lookup returns a public address, so the adapter's own checks run.
- A fetch shim in the executor process sends `api.razorpay.com` to the fake and blocks every other host. The connector code is unchanged.
- Keys and the certificate are made for each run.

Results of the run (the executor's own answer is recorded for each refusal):

| Test                                  | Status | What the executor answered                                    |
| ------------------------------------- | ------ | ------------------------------------------------------------- |
| 01 Valid authorized refund            | PASS   | accepted; one refund created                                  |
| 03 Amount changed after authorization | PASS   | 403, "the signature does not verify"; no refund               |
| 05 Replay the same authorization      | PASS   | 200 from its ledger, with the stored answer; no second refund |
| 06 Expired authorization              | PASS   | 403, "the release expired"; no refund                         |
| 08 Invalid signature                  | PASS   | 403, "the signature does not verify"; no refund               |
| 09 Wrong audience                     | PASS   | 403, "is not this endpoint"; no refund                        |

Not tested: 14 and 15. The verifier reads trust records from core's runtime, and this path does not produce one. 02, 04, 07 and 10 to 13 are not covered on the journey.

Limits:

- The journey starts at core's release adapter, not at the runtime's policy decision. So test 02 (limit) and test 04 (vendor change) are not tested here.
- The executor's release ledger is in memory (`PARMANA_ALLOW_MEMORY_LEDGER`), so the run does not test restart (test 12).
- Test 03 and test 08 both show "the signature does not verify". Test 03 changes the amount in transit, so the signature no longer matches the content. That is how the executor detects the change.

## Stage A runtime journey (decision and trust record)

`scripts/fsat/stage-a-runtime-journey.ts` runs one refund through core's runtime: the policy decision, the signed authorization, the release, the executor, and the independent verifier. The canonical policy is used unchanged: `refund-authorization` 2.1.0, which core binds to `payments:refund`.

Results (run twice, same outcome):

| Test                                  | Status | Evidence                                                   |
| ------------------------------------- | ------ | ---------------------------------------------------------- |
| 01 Valid authorized refund            | PASS   | runtime records; executor 200; one refund                  |
| 02 Refund above permitted limit       | PASS   | the policy refuses above its maximum; no release sent      |
| 03 Amount changed after authorization | PASS   | executor: "the signature does not verify"; no refund       |
| 04 Vendor changed after authorization | PASS   | executor: "the signature does not verify"; no refund       |
| 05 Replay                             | PASS   | executor answers 200 from its ledger; no second refund     |
| 06 Expired authorization              | PASS   | executor: "the release expired"; no refund                 |
| 08 Invalid signature                  | PASS   | executor: "the signature does not verify"; no refund       |
| 09 Wrong audience                     | PASS   | executor: "is not this endpoint"; no refund                |
| 14 Tamper with evidence               | PASS   | the verifier rejects the record with one amount changed    |
| 15 Independent verification           | PASS   | the verifier CLI accepts the record; correspondence passed |

Not tested: 07 (revoked authority), 10 (policy hash changed), 11 (concurrent duplicates), 12 (executor restart; the release ledger is in memory), 13 (provider timeout).

Changes to examples, needed for the journey:

- `examples/shared/helpers/demo-approval.ts`: the demo approver may approve `payments:refund`, and its capability list and public key are exported, so a verifier trust file can name it. Signing is unchanged. The examples' other runs are not affected.

Limits:

- The gateway's connector slot is used, as the examples use it, not the connector registry. The registry's identities, credential providers and audit sink are not exercised.
- The translation layer maps the gateway's request onto the adapter's request. The adapter still builds and signs the release.
- The `eligibility-source` is a stand-in that answers with the values the transaction declares. It is not a business system. The manager approval is the demo approver's signature, not a person's step-up signature.
- The executor's release ledger is in memory for the run.

Finding (resolved 2 January 2027 by PR #1194, merged as `10c08242`): core recorded every executor refusal as an **unknown outcome**. The executor's 403 "release refused" answer, given before any release runs, is now a **refusal** with its reasons and "nothing was executed". Other failures, including the 502 unknown outcome and timeouts, stay unknown. Journey tests 03, 04, 06, 08 and 09 show the refusal reasons. Test 13 is unchanged.

## Test 07: revoked authority (runtime journey)

Added to `scripts/fsat/stage-a-runtime-journey.ts`. The policy is `agent-payment-limit` from `examples/09-per-agent-authority`, which requires an authority grant. The caller's grant is revoked, so the runtime refuses as revoked before any release (`NOT_AUTHORIZED ... was revoked`), and no release is sent. A control with an active grant for the same caller and amount is released once, so the refusal is caused by the revocation and not by the setup.

Status: PASS (journey run, 07). Tests 10, 11, 12 and 13 remain NOT TESTED.

## Test 10: policy changed after authorization (runtime journey)

The runtime decides and signs an authorization under the `agent-payment-limit` policy. The control releases it once. In the changed case the same release reaches a gateway whose policy repository holds an edited copy of the policy (one rule threshold changed, same name and version). The gateway recomputes the policy hash at release, reports `policyContentMismatch`, refuses, and calls the connector zero times.

Limit: the refusal message also lists `nonceUnseen` as failed. Core attempts the nonce check only after the earlier checks pass, so the flag is false once the policy check fails. This is how core reports it; the cause is the policy mismatch.

Status: PASS (journey run, 10). Tests 11, 12 and 13 remain NOT TESTED.

## Test 11: concurrent duplicates (runtime journey)

Five submissions of the same business transaction are sent at once to one runtime, which has one transaction repository. Exactly one is accepted and released, and the other four are refused with `DUPLICATE_BUSINESS_TRANSACTION`. The connector is called once. The control sends one submission, which is released once.

Limits: the transaction repository is in memory. The test shows the atomic check for one process. It does not cover the Postgres unique constraint, or duplicates arriving at two processes.

Status: PASS (journey run, 11). Tests 12 and 13 remain NOT TESTED.

## Test 12: executor restart (runtime journey)

The journey sends the release from test 01 to an executor whose release ledger is in Postgres (`PARMANA_NONCE_STORE=postgres`). That executor is stopped, and a second one starts on the same database. Replaying the release must get the stored answer (200), with no second refund. The first run must make one refund, which proves the database was empty for this run.

Status: BLOCKED. The run needs a disposable Postgres database, given to the harness as `FSAT_DATABASE_URL`. Without it the test reports BLOCKED. The database path has been written and lint-checked, but it has not been run, because no database is available in this session. A run on a database that already holds the release reports INCONCLUSIVE.

Test 13 remains NOT TESTED.

**Update: test 12 PASS.** Run on the owner's Windows machine against a disposable Neon database, using a role that can create tables in `public`. The first executor made one refund, the second executor (after a restart on the same database) returned the stored answer (200), and no second refund was made. The earlier BLOCKED and INCONCLUSIVE results came from the harness (a fixed transaction id, the missing executor migration, and a hidden migration error), and those are fixed on this branch.

Journey status after this run: 15 PASS, 1 NOT TESTED (test 13).

**Test 13 (provider timeout): PASS on the journey.** The executor's connector budget was set to 1.5 s (`PARMANA_CONNECTOR_TIMEOUT_MS`). The fake provider recorded the refund and answered after 4 s. The executor answered **502 EXECUTION_OUTCOME_UNKNOWN**, not 200. One refund exists at the provider, and a replay of the same release created no second refund. This shows the executor reports an unknown outcome rather than success. It does not show what the runtime records for that state; the runtime's handling of unknown outcomes is covered by the refusal text in test 03. The test uses the executor's own connector budget, not a provider outage.

Journey status with test 13 in place: all 15 tests are mapped. Test 12 needs a disposable database (BLOCKED here, run on the owner's machine).

**Correction to the test 13 entry (dated 2027-01-02).** The PASS above holds for the executor checkout in the sandbox, which includes the D45 unknown-outcome fix (PR #21, commit 6aa00dd). On the owner's Windows machine, `D:\last\parmana-executor` answered **200 with `success: false` and `connector failed: timeout`** after the provider had created the refund. That is a known failure for a refund that may exist, which is the case D45 was written to prevent. Test 13 now requires 502 `EXECUTION_OUTCOME_UNKNOWN` and reports FAIL for any other answer. The owner's executor checkout needs checking against commit 6aa00dd before any result for test 13 on that checkout is treated as valid.

**Resolution of the test 13 correction (dated 2027-01-02).** The owner rebuilt the executor (`npm ci`, `npm run build`) at `6aa00dd`. The earlier 200 with `success: false` came from a stale `dist` compiled before the D45 fix, not from the source. With a fresh build, test 13 answers 502 `EXECUTION_OUTCOME_UNKNOWN`, and all 15 journey tests pass on the owner's Windows machine. The journey runs the compiled executor, so an executor checkout needs `npm run build` after every pull.

## Status on 2 January 2027

| Test | Name                     | Status                 | Evidence                                                                                                     |
| ---- | ------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| 01   | Valid refund             | PASS                   | Journey; owner's run at core `c53fd207`, executor `6aa00dd`                                                  |
| 02   | Above limit              | PASS                   | Journey                                                                                                      |
| 03   | Amount changed           | PASS                   | Journey                                                                                                      |
| 04   | Vendor changed           | PASS                   | Journey                                                                                                      |
| 05   | Replay                   | PASS                   | Journey                                                                                                      |
| 06   | Expired                  | PASS                   | Journey                                                                                                      |
| 07   | Revoked authority        | PASS                   | Journey, in memory grant registry                                                                            |
| 08   | Invalid signature        | PASS                   | Journey                                                                                                      |
| 09   | Wrong audience           | PASS                   | Journey                                                                                                      |
| 10   | Policy hash changed      | PASS                   | Journey, recording connector                                                                                 |
| 11   | Concurrent duplicates    | PASS                   | Journey, in-memory repository                                                                                |
| 12   | Executor restart         | PASS (owner's machine) | Disposable Postgres database; BLOCKED in the sandbox and in CI                                               |
| 13   | Provider timeout         | PASS (executor side)   | Executor answers 502 `EXECUTION_OUTCOME_UNKNOWN` after a rebuild; a stale build answered 200 `success false` |
| 14   | Tamper with evidence     | PASS                   | Verifier rejects an amount change                                                                            |
| 15   | Independent verification | PASS                   | Verifier CLI accepts the run's record with core's public key                                                 |

Summary: 15 of 15 journey tests pass on the owner's machine. The whole system is not validated until the owner accepts this evidence. Open items are in `docs/assurance/OPEN_ITEMS.md`, section 7.

**Run on 2 January 2027 (owner's Windows machine, after a pull).** Core `ecb4f2af` on `claude/fsat-executor-restart`, executor `6aa00dd` rebuilt. All 15 journey tests pass (`PASS 16` with `journey.run`). The first run before the rebuild failed test 13 with the stale-build answer, and the build-freshness check did not stop it, so that check does not yet prove the build matches the source. The owner's checkout did not include the guard tests or the freshness check. Results are recorded in `docs/ASSURANCE_RESULTS.md`, and the open items are in `docs/assurance/OPEN_ITEMS.md`, section 7 (FSAT-2, FSAT-9).
