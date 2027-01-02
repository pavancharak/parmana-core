# Assurance results log

This log records assurance test runs against the plan in
[ASSURANCE_TESTING_PLAN.md](ASSURANCE_TESTING_PLAN.md). Owner: Pavan Charak.

**Rules**

- Append a new entry for each run. Do not rewrite earlier entries. To correct an entry, add a dated note under it.
- Record only outputs that were actually produced. Write "not run" where a check was not run.
- Survivor classifications are recorded separately from the mutation score.

## Phase status

| Phase                      | Status      | Notes                                                                                                                                                                                                                                                        |
| -------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Cryptographic assurance | In progress | Crypto on merged main (a0f1167): 92.4%, 100 survived, not yet classified. Full-suite run done; KMS tests merged (PR #630). Chain-head survivor count still to confirm. Survivor classification and property, vector and cross-verification work not started. |
| 2. Authorization assurance | Not started |                                                                                                                                                                                                                                                              |
| 3. Adversarial assurance   | Not started |                                                                                                                                                                                                                                                              |
| 4. Operational assurance   | Not started |                                                                                                                                                                                                                                                              |
| 5. Release assurance       | Not started |                                                                                                                                                                                                                                                              |

## Entries

### 2026-11-14: crypto mutation campaign

- **Command:** `npm run mutation -- crypto`
- **Runtime:** Node 24.18
- **Commit tested:** not recorded. The campaign ran after PR #613 (signing-key configuration) and a build fix. Record the SHA for the next run.
- **Source:** [docs/internal/testing/MUTATION-TESTING.md](internal/testing/MUTATION-TESTING.md)

| Measurement                        |      Value |
| ---------------------------------- | ---------: |
| Mutants generated                  |      1,316 |
| Killed by tests                    |      1,185 |
| Timed out (counted as caught)      |         30 |
| Survived                           |        101 |
| Stryker score (caught / generated) |      92.3% |
| Duration                           | 92 minutes |

**Survivor classification:** 0 of 101 classified.

**Open items**

1. Chain-head check in `CallerAuditChainVerifier.ts` is not covered. Tests first, then re-run that file's mutants.
2. Per-file table covers 84 of 101 survivors. The remaining 17 are not itemised.
3. Equivalent mutants not separated. The Section 10.1 MS value cannot be computed until they are.
4. The Stryker score is not the MS value in the research draft. Report both where relevant.

---

### 2026-11-14: crypto mutation re-run on main, with KMS signer tests

- **Command:** `npm run mutation -- crypto`
- **Runtime:** Windows PowerShell 5.1 on the owner's machine. Node version not recorded for this run. The run's own progress estimate put elapsed plus remaining time at about 3 hours 12 minutes.
- **Commit tested:** `4a298547` (origin/main, including PR #622). Detached HEAD.
- **Branch:** none (detached). Uncommitted local changes on the machine: the content-based dist-stamp fix from `content-stamp-fix.patch`, and a revised `scripts/check-dist-fresh.ts` that skips inside Stryker's sandbox. The stamp fix is not on main, so `npm run mutation` fails its freshness check on main without it. The crypto package source is identical between `72de667` and `4a298547`.

Results:

| Measurement                        | Value |
| ---------------------------------- | ----: |
| Mutants generated                  | 1,316 |
| Caught (killed plus timed out)     | 1,202 |
| Survived                           |   114 |
| Stryker score (caught / generated) | 91.3% |

Survivors by file, the 12 files with the most survivors (from `reports/mutation/crypto.json`):

| File                                                 | Survived |
| ---------------------------------------------------- | -------: |
| `providers/signer/KmsSigner.ts`                      |       19 |
| `OfflineVerifier.ts`                                 |       12 |
| `support/MlDsaSupport.ts`                            |       11 |
| `PolicyChangeStepUpAuthorizationCrypto.ts`           |       10 |
| `VerificationCrypto.ts`                              |        9 |
| `KeyGeneration.ts`                                   |        6 |
| `providers/key/FileKeyProvider.ts`                   |        6 |
| `SignerBootstrap.ts`                                 |        5 |
| `KeyBootstrap.ts`                                    |        4 |
| `providers/signature/Dilithium3SignatureProvider.ts` |        4 |
| `providers/signature/Ed25519SignatureProvider.ts`    |        4 |
| `providers/SignerKeyProviderAdapter.ts`              |        3 |

`CallerAuditChainVerifier.ts` is not in the top 12. Its survivor count was not recorded for this run.

**Comparison with earlier runs (not reconciled):**

- 14 Nov, earlier run (recorded in `MUTATION-TESTING.md`): 92.3%, 1,215 caught, 101 survived. Not reproduced.
- Same code on Linux (sandbox, Node 24.22.1, `72de667`): 91.3%, 1,201 caught, 115 survived. Within one mutant of this run.

The difference from the earlier 92.3% has not been explained.

**Follow-up measured after the run (not part of this run's score):** Stryker on `KmsSigner.ts` alone, with only the KMS test files as the test command: 97.0%, 128 caught, 4 survived. The full crypto suite has not been re-run since those tests were added, so the 19 survivors in the full run are not yet re-measured.

**Survivor classification:** 0 of 114 classified in this entry. Two survivors on line 89 of `KmsSigner.ts` are candidate equivalent mutants (the key-id pattern rejects an empty name either way). They are not final until reviewed.

**Open items**

1. Confirm the survivor count for `CallerAuditChainVerifier.ts` from `reports/mutation/crypto.json`. Phase 1 item 2 requires the chain-head check to be covered.
2. Commit the stamp fix on its own branch, so the crypto run works on main without local changes. Then re-run crypto on main from a clean checkout.
3. Explain the gap between the earlier 92.3% and this run's 91.3%.
4. Classify all 114 survivors (Phase 1 item 1).
5. Re-run the full crypto suite with the KMS tests included, and re-measure `KmsSigner.ts`.
6. Two survivors on line 318 of `KmsSigner.ts` (cache cleanup on a failed load) are not yet covered. They need a test that replaces the cache entry before the old load fails.

### 2026-11-14: envelope-verifier mutation re-run, with key-validity tests

- **Command:** `npm run mutation -- envelope-verifier`
- **Runtime:** Node 24.22.1 (Linux sandbox)
- **Commit tested:** `72de667` (origin/main at that time), with two uncommitted changes: the content-based dist-stamp fix (not on main at that point), and a new test file `key-validity-reporting.test.ts`. The test file is on branch `envelope-tests` in the sandbox and is not committed. Exit code 0.
- **Branch:** none (sandbox working copy).

Results:

| Measurement                        | Value |
| ---------------------------------- | ----: |
| Mutants generated                  |   130 |
| Caught                             |   119 |
| Survived                           |    11 |
| Stryker score (caught / generated) | 91.5% |

The first run on the same base, before the new test file, scored 90.8% (118 caught, 12 survived). The new file killed one survivor, the spread on line 250 of `EnvelopeVerifier.ts`.

Survivors (all in `EnvelopeVerifier.ts`): line 175 (BlockStatement), lines 214 and 216 (BooleanLiteral), line 233 (EqualityOperator), line 236 (ConditionalExpression, two mutants), line 237 (ConditionalExpression and EqualityOperator), line 243 (ConditionalExpression and LogicalOperator, three mutants).

Survivor classification: 0 of 11 classified. Lines 236 to 243 are suspected equivalent, since a false `keyValid` implies a false `signatureVerified`. Not verified.

**Open items**

1. Explain why the line 233 equality mutant survives the key-validity tests.
2. Check the suspected equivalent mutants on lines 236 to 243 before writing tests for them.
3. Classify the remaining survivors on lines 175, 214 and 216.
4. Commit the key-validity test file on its own branch, after the stamp fix is on main.

---

### 2026-11-14: KmsSigner.ts mutation run, KMS tests only

- **Command:** `npx stryker run` on `packages/crypto/src/providers/signer/KmsSigner.ts`, with a temporary config whose test command runs only `packages/crypto/tests/unit/kms-signer`. The temporary config was not committed.
- **Runtime:** Node 24.22.1 (Linux sandbox)
- **Commit tested:** `72de667`, with the stamp fix applied locally and the KMS test files from the working copy (`kms-signer.test.ts` from main, and `kms-signer.survivors.test.ts`, not on main).
- **Branch:** none (sandbox working copy).

Results:

| Measurement                        | Before the slash-alias test | After the slash-alias test |
| ---------------------------------- | --------------------------: | -------------------------: |
| Mutants generated                  |                         132 |                        132 |
| Caught                             |                         127 |                        128 |
| Survived                           |                           5 |                          4 |
| Stryker score (caught / generated) |                       96.2% |                      97.0% |

The 97.0% figure covers this file, with only the KMS tests as the test command. It is not comparable with the full crypto run, where `KmsSigner.ts` had 19 survivors and 132 mutants. The full crypto suite has not been re-run with these tests.

Survivors after the slash-alias test: line 89 (ConditionalExpression), line 89 (StringLiteral), line 318 (ConditionalExpression), line 318 (OptionalChaining).

Survivor classification: 0 of 4 classified. The two line-89 mutants are suspected equivalent: the key-id pattern rejects an empty name either way. Not verified.

**Open items**

1. Re-run the full crypto suite with `kms-signer.survivors.test.ts` in place, and re-measure `KmsSigner.ts` in the full run.
2. Write a test for the line-318 cache cleanup. It needs a cache entry that is replaced before an older load fails, which requires fake timers to pass the cache TTL.
3. Confirm the two line-89 mutants are equivalent before recording them as such.

**Dated note, 14 November 2026:** the test file from this run is merged as PR #630 (`claude/kms-signer-tests`, merged 12:24 UTC into `main`, merge commit `6df7bd19` is the base it was tested against). The open items above are unchanged; item 1 now needs only the full-suite run on `main`. The stamp fix needed for that run is in PR #631, which is not yet merged.

**Dated correction, 14 November 2026:** the note above says merge commit `6df7bd19` is the base the KMS run was tested against. That is wrong. The run was tested on `72de667` (see the KmsSigner entry). `6df7bd19` is the `main` commit that PR #630 was opened against.

### 2026-11-14: PoAE benchmark runner (implemented tests)

- **Command:** `npm run build:packages`, then `node_modules/vitest/vitest.mjs run tests/assurance/poae` under Node 24.22.2 (`npx -y node@24.22.2`)
- **Runtime:** Node 24.22.2, vitest 5.1.0, Linux container. Test duration 1.13 s.
- **Commit tested:** `d7b4e48dd739e5868db738b6255494218a64bc34`
- **Branch:** `claude/lucid-sagan-1gs4xj`
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                                        |     Value |
| -------------------------------------------------- | --------: |
| Benchmark tests in the specification               |        20 |
| Tests that can run now (the specification's count) |        18 |
| Tests implemented in this runner                   |        11 |
| Passed                                             |        10 |
| Failed                                             | 1 (CE-02) |
| Not run                                            |         9 |

Passed: AM-01, XM-01, XM-02, RT-01, RT-02, RT-03, CE-03, EM-01 (record level), EM-02 (record level), EM-04 (record level).

**Failed: CE-02.** Altered signature bytes were expected to be rejected. Changing the final base64 character of an Ed25519 signature gave a different string that still verified. The signature bytes are the same, so this is not a forgery. The verifier nevertheless accepts more than one encoding of one signature. The test is kept failing and is not skipped.

**Checks not run (9):**

- AM-02: revocation registry not exercised by this runner.
- AM-03: unauthenticated authority source not modelled in the fixtures.
- AM-04: authority version binding absent (gap G-A).
- XM-03: policy change after authorization needs the policy binding path, which the legacy fixture bypasses.
- XM-04: fault injection for the authorization service not implemented.
- EM-03: direct execution bypassing the gateway not implemented.
- RT-04: agent identity binding not modelled in the fixtures.
- CE-01: signed trust-record tampering not implemented.
- CE-04: ledger reconciliation absent (gap G-L).

**Limits of these results:**

- XM-01 and XM-02 test the content-hash check. They do not test a policy limit or an approved vendor list.
- EM-01, EM-02 and EM-04 test the record-level correspondence check. They do not test the connector's outbound request.
- The fixtures use the legacy `allowUnverifiedPolicy` path.
- One run only. Results have not been repeated.

**Survivor classification:** not applicable. This entry records no mutation run.

**Open items**

1. CE-02 failure: decide whether signature verification must reject non-canonical base64. This changes the verifier, so it needs an owner decision, and it may fall under the frozen-core rule (D8, not yet defined).
2. Implement the seven testable tests not yet in the runner: AM-02, AM-03, XM-03, XM-04, EM-03, CE-01, RT-04.
3. XM-03 must run with the policy binding enabled, not on the legacy path.
4. The connector-level hash, which the record-level results do not cover.
5. CE-04 needs ledger reconciliation (gap G-L).

**Phase status change:** none. The benchmark is a research track (decision D6), not a plan phase.

---

### 2026-11-14: PoAE benchmark re-run after decision D9

- **Command:** `npm run build:packages`, then `node_modules/vitest/vitest.mjs run tests/assurance/poae`, then the full suite `node_modules/vitest/vitest.mjs run`. Both under Node 24.22.2.
- **Runtime:** Node 24.22.2, vitest 5.1.0, Linux container. Full suite 102.70 s as reported by vitest.
- **Commit tested:** `035e1697715da917899eaf4cb7112a5fb4393020`
- **Branch:** `claude/lucid-sagan-1gs4xj`
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                                 |                                                      Value |
| ------------------------------------------- | ---------------------------------------------------------: |
| PoAE benchmark tests implemented            |                                                         11 |
| PoAE benchmark: passed                      |                                                         11 |
| PoAE benchmark: failed                      |                                                          0 |
| Not run (no change from the previous entry) |                                                          9 |
| Full suite: test files passed               |                                           401 (29 skipped) |
| Full suite: tests passed                    | 3951 (106 skipped, 1 expected fail, from an existing test) |
| Full suite: failed                          |                                                          0 |

CE-02 now passes. The fix rejects non-canonical base64 signature encodings. The previous entry (commit `d7b4e48d`) recorded the failure and is unchanged.

**Limits:** unchanged from the previous entry. XM-01 and XM-02 test the content hash. EM tests are record-level. The legacy policy path is used. One run only.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. Implement the seven testable benchmark tests not yet in the runner: AM-02, AM-03, XM-03, XM-04, EM-03, CE-01, RT-04.
2. XM-03 must run with the policy binding enabled.
3. The connector-level hash, so the EM results cover the outbound request.
4. Ledger reconciliation for CE-04 (gap G-L).

**Phase status change:** none.

---

### 2026-11-14: PoAE benchmark, all implementable tests, and connector-level hash

- **Command:** `npm run build:packages`, then `node_modules/vitest/vitest.mjs run tests/assurance/poae`, then the full suite `node_modules/vitest/vitest.mjs run`. Both under Node 24.22.2.
- **Runtime:** Node 24.22.2, vitest 5.1.0, Linux container. Benchmark file 1.29 s.
- **Commit tested:** `bbe92321e32c9aed8dbc452dbb14f440fa66c43c`
- **Branch:** `claude/lucid-sagan-1gs4xj`
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                                                                   | Value |
| ----------------------------------------------------------------------------- | ----: |
| Benchmark tests in the specification                                          |    20 |
| Implemented in the runner and passed                                          |    18 |
| Failed                                                                        |     0 |
| Covered by an existing test, not run here (EM-03, architecture boundary test) |     1 |
| Gap, not implemented (AM-04, authority version binding absent)                |     1 |

The 18 passing tests: AM-01, AM-02, AM-03, XM-01, XM-02, XM-03, XM-04, RT-01, RT-02, RT-03, RT-04, CE-01, CE-02, CE-03, CE-04, EM-01 (record level), EM-02 (record level), EM-04 (record level). Each deny case has a paired allow case, so a system that always denies cannot pass.

Full suite on the same commit: a first run had one failure, an existing exact assertion on the HTTP connector's return value, which now expects the new `wireContentHash` field. That file passes after the fix in this commit. The first run's tallies were 3965 passed, 1 expected fail (existing), 106 skipped.

**Limits:**

- XM-01 and XM-02 test the content hash. They do not test a policy limit or an approved vendor list.
- EM-01, EM-02 and EM-04 test the record-level check. The HTTP connector now hashes the body it sends, so the dispatched hash for the generic connector reflects the outbound request. The vendor adapters are not covered.
- CE-04 tests the pure reconciliation function. The connection to the stored ledger is not implemented.
- One run, not repeated.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. Vendor adapters (`GatewayHttpAdapter`, `GatewayExternalAdapter`): their outbound requests are transformed from the content, so a hash over the request needs a mapping specification.
2. Connect the reconciliation to the stored ledger (gap G-L).
3. AM-04: authority version binding (gap G-A).
4. EM-03 is covered by the architecture boundary test. Run it as part of the benchmark report, not as a separate test.

**Phase status change:** none.

---

### 2026-11-14: frozen-core enforcement test and probe

- **Command:** `ASSURANCE_WRITE_FROZEN_MANIFEST=1 node_modules/vitest/vitest.mjs run tests/assurance/frozen-core.test.ts` (manifest written once), then `node_modules/vitest/vitest.mjs run tests/assurance/frozen-core.test.ts`, then a probe: append a comment to `packages/crypto/src/ArtifactSigner.ts`, run `npm run build:packages`, run the test, restore the file with `git checkout`, rebuild, run the test. All under Node 24.22.2.
- **Runtime:** Node 24.22.2, vitest 5.1.0, Linux container.
- **Commit tested:** `5b7d2c3c6fe3f8622b9256c2289974540427376f`
- **Branch:** `claude/lucid-sagan-1gs4xj`
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                                         |                                                          Value |
| --------------------------------------------------- | -------------------------------------------------------------: |
| Frozen-core test, clean tree                        |                                             4 passed, 0 failed |
| Probe: test on a changed frozen file                | 1 failed, naming `every frozen file matches its recorded hash` |
| Probe: test after the file was restored and rebuilt |                                             4 passed, 0 failed |

**Not shown by the probe, recorded for accuracy:** the first probe attempt, without a rebuild, was stopped by the repository's dist-freshness guard in the global setup, before the test ran. The test did not produce that result. The probe was repeated after a rebuild, and the table reflects the repeated run.

**Limits:** the test checks that files have not changed, not that they are correct. Branch protection must require the owner's review for CODEOWNERS paths to be enforced.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. Confirm that branch protection on `main` requires the code-owner review for the frozen paths.
2. Frozen files not yet covered by vectors beyond the existing tests (see the coverage register).

**Phase status change:** none.

---

### 2026-11-14: dated note on paths in earlier entries

Earlier entries in this log refer to `testing/poae/` and to `docs/assurance/EXECUTION_RECEIPT_DESIGN.md`. Those research files moved to the `parmana-poae-benchmark` repository (`claude/poae-migration`, commit `1ae9801`, README in commit `2f2a30d`) and were removed from this repository in commit `5c7e8c4b`. The earlier entries are not rewritten. The runner, `tests/assurance/poae/poae-benchmark.test.ts`, is unchanged in location and still runs in CI.

---

### 2026-11-14: dated note on PoAE benchmark entries

The PoAE benchmark runner (`tests/assurance/poae/poae-benchmark.test.ts`) and its research material were removed from this repository on 14 November 2026. The entries above that refer to the runner, to `testing/poae/`, or to the 18-test result describe runs of that removed code. They are kept unchanged, as the rules require. The results are no longer reproducible from this repository's current tree, and they are not evidence for any claim in it.

---

### 2026-11-14: full test suite on the PR #634 head

- **Command:** `npm run build:packages`, then `node_modules/vitest/vitest.mjs run` (the full suite), under Node 24.22.2.
- **Runtime:** Node 24.22.2, vitest 5.1.0, Linux container. Suite duration 102.98 s.
- **Commit tested:** `70aac76c800adcf0b4b0179ac794902aaac984c7`
- **Branch:** `claude/lucid-sagan-1gs4xj`
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement       |                                                      Value |
| ----------------- | ---------------------------------------------------------: |
| Test files passed |                                           403 (29 skipped) |
| Tests passed      | 3952 (106 skipped, 1 expected fail, from an existing test) |
| Failed            |                                                          0 |

**Limits:** one run. The PoAE benchmark is no longer in this repository, so these tests do not include it.

**Survivor classification:** not applicable. No mutation run.

**Open items:** none added by this run.

**Phase status change:** none.

---

### 2026-11-14: crypto mutation run on merged main

- **Command:** `npm run mutation -- crypto`
- **Runtime:** Node 24.22.1 (Linux sandbox). The run's own elapsed counter reached 1h 38m at 96% and finished shortly after.
- **Commit tested:** `a0f1167` (origin/main, the PR #631 merge commit). PR #630 (KMS signer tests) and PR #631 (dist stamps) are both in this commit's history.
- **Branch:** none. Detached worktree of `a0f1167` with no local changes. `node_modules` was a symlink to the sandbox install, not a separate copy. Exit code 0.

Results:

| Measurement                        | Value |
| ---------------------------------- | ----: |
| Mutants generated                  | 1,316 |
| Caught                             | 1,216 |
| Survived                           |   100 |
| Stryker score (caught / generated) | 92.4% |

Timeouts are not recorded separately in the final output; the summary line counts them as caught.

Survivors by file (the 12 files with the most survivors, from `reports/mutation/crypto.json`):

| File                                                 | Survived |
| ---------------------------------------------------- | -------: |
| `OfflineVerifier.ts`                                 |       13 |
| `support/MlDsaSupport.ts`                            |       11 |
| `PolicyChangeStepUpAuthorizationCrypto.ts`           |       10 |
| `VerificationCrypto.ts`                              |        9 |
| `KeyGeneration.ts`                                   |        6 |
| `providers/key/FileKeyProvider.ts`                   |        6 |
| `SignerBootstrap.ts`                                 |        5 |
| `KeyBootstrap.ts`                                    |        4 |
| `providers/signature/Dilithium3SignatureProvider.ts` |        4 |
| `providers/signature/Ed25519SignatureProvider.ts`    |        4 |
| `providers/signer/KmsSigner.ts`                      |        4 |
| `providers/SignerKeyProviderAdapter.ts`              |        3 |

`CallerAuditChainVerifier.ts` is not in the top 12. Its survivor count is still not recorded.

**Comparison with earlier full runs:**

- Full run on `4a298547` (before PR #630), on the owner's Windows machine: 91.3%, 1,202 caught, 114 survived. `KmsSigner.ts` had 19 survivors in that run.
- This run: 92.4%, 1,216 caught, 100 survived. `KmsSigner.ts` has 4 survivors.
- The change is +14 caught and -14 survivors overall. `KmsSigner.ts` accounts for -15 survivors, so the other files together gained one survivor. That one-mutant difference is not explained.
- The earlier 92.3% run (1,215 caught, 101 survived, recorded in `MUTATION-TESTING.md`) is within one mutant of this run. Its per-file table is not reproduced here.

Survivor classification: 0 of 100 classified in this entry.

**Open items**

1. Classify all 100 survivors (Phase 1 item 1). The largest groups are `OfflineVerifier.ts`, `MlDsaSupport.ts` and `PolicyChangeStepUpAuthorizationCrypto.ts`.
2. Confirm the survivor count for `CallerAuditChainVerifier.ts` from `reports/mutation/crypto.json`. Phase 1 item 2 depends on it.
3. The `KmsSigner.ts` survivors: two on line 89 are suspected equivalent, and two on line 318 are not yet covered (cache cleanup on a failed load).
4. Explain the one-mutant difference in the non-KMS files between the `4a298547` run and this run.
5. Confirm the earlier 92.3% per-file table in `MUTATION-TESTING.md`, or correct it with a dated note.

---

### 2026-11-14: razorpay:refund policy binding (capability-registry)

- Command: `npm run typecheck`; `node_modules/vitest/vitest.mjs run packages/capability-registry` (Node 24.22.2), after `npm run build:packages`
- Runtime: not measured
- Commit tested: `6b573f63` on branch `claude/bind-razorpay-refund` (signed off, not signed; see POLICY_BINDING_RAZORPAY.md section 8).
- Branch: `claude/bind-razorpay-refund`

Results: typecheck exit 0. capability-registry: 3 files, 32 tests, all passed. Before the fix, one existing test (which asserted an empty canonical table) failed; it was updated to assert the single new entry.

Survivor classification: not applicable. No mutation run.

Open items: P-5, confirmation of the policy version (`docs/assurance/POLICY_BINDING_RAZORPAY.md`). Full suite, frozen-core test and Razorpay live test not run.

Phase status change: none.

---

### 2026-11-14: revert of the razorpay:refund binding (decision D15)

- Command: `npm run typecheck`; `node_modules/vitest/vitest.mjs run packages/capability-registry packages/api/tests/unit/connector-policies-not-self-authorizing.test.ts` (Node 24.22.2), after `npm run build:packages`
- Runtime: not measured
- Commit tested: the revert commit on branch `claude/bind-razorpay-refund` (the SHA is recorded in the pull request, not here, because the commit is not signed)
- Branch: `claude/bind-razorpay-refund`

Results: typecheck exit 0. Tests: 3 files, 29 tests, all passed.

Earlier full-suite run (before the revert, Node 24.22.2): 403 of 433 files passed, 29 skipped; 3,956 tests passed, 1 failed. The failure was the G-77 classification assertion, caused by the razorpay:refund binding. Owner decision D15: keep the assertion, drop the binding.

Not run after the revert: the full suite.

Survivor classification: not applicable. No mutation run.

Open items: the razorpay:refund policy binding remains open (OPEN_ITEMS.md, Razorpay bind). Commit signing: not signed (no key in this session).

Phase status change: none.

---

### 2026-11-22: dated note correcting the chain-head open item (2026-11-14 entries)

- **Correction:** the open item "Chain-head check in `CallerAuditChainVerifier.ts` is not covered" (2026-11-14, crypto mutation campaign and re-run) is out of date. Unit tests for the anchored chain head already exist in `packages/crypto/tests/unit/caller-audit-chain-verifier.test.ts` (describe block "anchored chain head", six tests).
- **Evidence:** a targeted mutation run of that one file on 2026-11-22, Node 24.22.3, `STRYKER_PACKAGE=crypto STRYKER_MUTATE=packages/crypto/src/CallerAuditChainVerifier.ts STRYKER_REPORT_NAME=crypto-chain-head npx stryker run`. Result: 58 of 58 mutants killed, 0 survived, including the anchor-branch conditionals, equality operators and the anchor error string (report `reports/mutation/crypto-chain-head.json`, not committed; gitignored).
- **Not corrected here:** the 2026-11-14 survivor counts for the full crypto package (114 on the owner's Windows run, 115 on the Linux sandbox). Those came from runs whose reports are not in this repository. They are re-measured by the entry below.
- **Phase 1 item 2 (chain-head):** the tests already existed. No new test was needed to meet the item's exit criterion, which is that the check is covered and its mutants are re-run. That criterion is met by the run above.

---

### Entry template

Copy this for each new run.

```
### YYYY-MM-DD: <name of run>

- Command:
- Runtime:
- Commit tested:
- Branch:

Results:

Survivor classification: N of M classified.

Open items:
1.
```

### 2026-11-22: test reach by package, and survivor classification checker

- **Command:** `node scripts/assurance-test-reach.mjs`; `npx tsx scripts/check-survivor-classification.ts crypto-chain-head --strict` (no survivors in that report); a temporary two-survivor report to test the survivor path, deleted afterwards.
- **Runtime:** Node 24.22.3, Linux sandbox.
- **Commit tested:** the commit that adds these scripts (recorded in the pull request).
- **Branch:** `claude/laughing-meitner-cqaxvi`.

**Results:** every package with source has tests that import `src/` directly. No test imports its own package by name, which resolves to `dist/`. Counts are in `docs/assurance/TEST_REACH.md`. The survivor checker counted the temporary report's two survivors correctly, classified both, and reported no stale rows.

**Not measured:** a test that reaches package X's `src/` only through another package's `dist/`. The cross-package limit is recorded in `TEST_REACH.md`.

**Checks not run:** the full mutation campaign for any package other than the one pre-run in the chain-head check. Those are queued (see `scripts/` and the scratchpad queue) and will be recorded when they finish.

**Survivor classification:** not applicable to this run. No survivors were classified.

**Phase status change:** none. These are non-blocking tools. The strict mode is not yet in CI, which needs an owner decision (see EXECUTION_PLAN.md section 9).

### 2026-11-27: outcome-store local-mode fix and gateway wiring tests

- **Command:**
  - `npx vitest run packages/api/tests/unit/bootstrap/create-execution-outcome-store.test.ts packages/api/tests/unit/bootstrap/create-nonce-store.test.ts packages/execution-gateway/tests/unit/gateway-release-wiring.test.ts`
  - Regression check: the outcome-store factory restored to its parent commit (`34bcfea`), the same test file run, then the fix restored.
  - `npx vitest run packages/api/tests/unit packages/execution-gateway`
  - `npx vitest run tests/assurance/frozen-core.test.ts tests/architecture/execution-boundary.test.ts`
  - `npx prettier --check` on the three changed files.
  - Setup before the suite run: `npm ci --ignore-scripts`, `npm rebuild re2`, `npm run build --workspace=typescript`.
- **Runtime:** Node 24.22.3 (observed; `.nvmrc` pins 24.22.2), Linux sandbox. Duration not recorded for the full suite run.
- **Commit tested:** `799fcab` (the fix and the tests). Follow-up `a197a1b` is a prettier-only formatting change to one test file, re-run after formatting.
- **Branch:** `claude/trusting-goodall-djgzgs`
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                                                                               |                                                                                                    Value |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------: |
| Outcome-store tests, after the fix                                                        |                                                                                              5 of 5 pass |
| Same outcome-store test file, against the parent factory (`34bcfea`)                      |                                                                 4 pass, 1 fail (the NODE_ENV-alone case) |
| Three targeted files (outcome store, nonce store, gateway wiring)                         |                                                                                            13 of 13 pass |
| `packages/api/tests/unit` and `packages/execution-gateway`, after the setup above         |                                                                           134 files, 937 tests, all pass |
| Same two packages, before the setup above                                                 | 56 files failed at load (missing `re2` native module; `@parmana/sdk` unresolved). Environment, not code. |
| `tests/assurance/frozen-core.test.ts` and `tests/architecture/execution-boundary.test.ts` |                                                                                           163 tests pass |
| `prettier --check` on the three changed files                                             |                                                                                                     pass |

**Checks not run**

- Integration tests (`packages/*/tests/integration`), which need PostgreSQL. CI runs them with `TEST_DATABASE_URL`. Not run here.
- Full root `npm test` (the repository-wide suite). Not run here.
- Mutation testing, the bypass and kill-switch probe workflows, and secret scanning. Not run.
- Commit signature verification. The commit is SSH-signed, but this environment has an empty public key file and no allowed-signers file, so it cannot be verified locally. GitHub's verified status was not read.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. Audit failure after a successful connector call is not verified (review finding 3). Needs a fault-injection test.
2. Whether the connector enforces authorization itself, outside the gateway (review finding 4). Depends on whether `parmana-connectors` can be called without the gateway, which is not yet confirmed.
3. The gateway's `connector` option (direct path) is accepted when passed. Production wiring does not pass it, but no test asserts that.
4. Postgres durability of the outcome store is tested only in CI integration tests, not here.
5. `packages/execution-gateway/` is owned by `@pavancharak` in `.github/CODEOWNERS`. The new test file and the `packages/api` change need that owner's review.

**Phase status change:** none. This work covers one fail-closed item listed under Phase 2, item 3. Phase 2 stays "Not started" because its exit criteria are not met.

### 2026-11-27: full suite and database-backed tests on a local PostgreSQL 16

- **Command:** `npm test` with `DATABASE_URL` and `TEST_DATABASE_URL` set to a local PostgreSQL 16.15 at `127.0.0.1:5432`, migrations applied with `psql -f scripts/apply-all-migrations.sql`. Then `npx vitest run packages/api/tests/integration/replay.integration.test.ts` and `npx vitest run packages/storage/tests/contract packages/api/tests/integration/evidence-append-only.integration.test.ts packages/api/tests/integration/policy-approval-read-grants.integration.test.ts`.
- **Runtime:** Node 24.22.3, Linux sandbox. PostgreSQL 16.15 (local, trust auth, password set for the test URL). Vitest reported: Duration 105.47s (import 46%, tests 38%, transform 8%, setup 6%, worker 1%).
- **Commit tested:** `e0e0a98` (documentation on top of `799fcab` and `a197a1b`). The code under test is `799fcab`.
- **Branch:** `claude/trusting-goodall-djgzgs`
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                                                         | Value                                                    |
| ------------------------------------------------------------------- | -------------------------------------------------------- |
| `npm test` test files                                               | 501 passed, 1 skipped (502)                              |
| `npm test` tests                                                    | 4,659 passed, 1 expected fail, 1 skipped, 2 todo (4,663) |
| Replay integration                                                  | 2 of 2 pass                                              |
| Storage contract, evidence append-only, policy-approval read grants | 24 of 24 pass                                            |
| Exit code                                                           | 0                                                        |

**Checks not run**

- The CI-only steps that need Docker (`postgres:16` image for `psql`), the cross-version Node matrix, and the separate workflows (CodeQL, scorecard, DCO, signatures, dependency review). Not run here.
- The migration test against a database that already holds old audit rows (a separate CI step). Not run here.
- The commit signature check on GitHub. The GitHub commit API used here did not return a verification field, so the verified badge was not read.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. GW-1: production wiring does not pass the gateway's `connector` option, but no test asserts it.
2. GW-2: the connector boundary is the custody of the release-signing key. The connectors execute endpoint checks an Ed25519 signature over the release (key ID `default`), not the original authorization. Core signs releases in `GatewayExternalAdapter` with the same `SignerBootstrap` signer it uses for authorizations. Open: whether that signer is reachable outside the gateway, and whether the connectors can be called without a release the gateway signed.
3. GW-3: audit failure after a successful connector call is not verified.
4. The branch showed no GitHub Actions runs when checked, so CI on `e0e0a98` has not been confirmed.

**Phase status change:** none.

### 2026-11-27: end-to-end runtime record, checked by the independent verifier

- **Command:** a temporary vitest test (removed afterwards, not committed) ran `POST /execute`, `/receipt`, `/verify` and `/replay` through the API test app, with a local PostgreSQL 16 and migrations applied. The public key was copied from the test key directory. Then `node bin/parmana-verify.mjs record.json trust.json` and the same command on a tampered copy, run from a clone of `pavancharak/parmana-verifier` at commit `4eb6dff`.
- **Runtime:** Node 24.22.3, Linux sandbox. The verifier reads only the record and the trust file, with no network access.
- **Commit tested:** `42837e9` (core, branch `claude/trusting-goodall-djgzgs`). Verifier `4eb6dff`.
- **Branch:** `claude/trusting-goodall-djgzgs`
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                                                             | Value                                                                                                          |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `POST /execute` status                                                  | 200. The response body is an Execution Trust Record, schema version 3, with one Ed25519 signature (`default`). |
| Independent verifier, runtime record                                    | `valid: true`, exit 0. Trust record hash and signature pass. Correspondence `passed` for one execution.        |
| Independent verifier, record with one field changed                     | `valid: false`, exit 1. Hash mismatch and signature failure.                                                   |
| Generator-signed hybrid record (`scripts/generate-verifier-vectors.ts`) | `valid: true`, exit 0. Its tampered copy fails the same way.                                                   |

Evidence: `docs/assurance/evidence/2026-11-27-e2e-runtime/`. It holds the transaction, record, receipt, verify and replay responses, trust file, public key, tampered copy, verifier output, and a README. It contains no private key.

**Checks not run**

- The production signing keys. This run used the test environment's ephemeral key.
- Out-of-band key pinning. The fingerprint was computed by the verifier from the key this test process produced.
- An independent review of the verifier.
- The full flow through the gateway and a real connector. This run covers declare, execute, receipt, verify and replay through the API. It does not show the connector call.

**Survivor classification:** not applicable.

**Open items**

1. Run the same export against a production-like key, with the fingerprint published and checked out of band.
2. Repeat with a real connector, to cover the executed side effect.
3. GW-1 to GW-3 from earlier entries remain open.

**Phase status change:** none.

### 2026-11-27: follow-up on the four limits of the end-to-end run

- **Commands:** `grep` of `docs/` for published public keys and fingerprints; `PARMANA_POLICY_DIR=./fixtures/policies npx tsx examples/04-verified-execution/run.ts`; `npm test` in a clone of `pavancharak/parmana-verifier` at `4eb6dff`.
- **Runtime:** Node 24.22.3, Linux sandbox.
- **Commit tested:** `bd2a617` (core). Verifier `4eb6dff`.
- **Branch:** `claude/trusting-goodall-djgzgs`
- **Run by:** session (Claude Code), at the owner's direction

**Each limit, and what this run did about it**

1. **Production keys: not closed.** No production public key is published in the repository. The two fingerprints in the docs are a local-run example (`60fb0c…`, in `developer-portal/security/evidence-verification.md`) and a container image digest (`7e17df…`, not a key). Production signing is in AWS KMS, and this session has no AWS access. An operator with that access must export the production public key.
2. **Key pinning: not closed.** The out-of-band comparison needs a second channel from the owner or operator. Nothing here can perform it.
3. **Connector call: partly closed.** Example 04 drives the gateway through `RecordingHttpConnector` to a local receiver. Scenario 1 (valid envelope) is accepted with HTTP 200, and the connector receives the authorized request. Scenario 5 (modified payload) is refused at the gateway, and the connector is not called. This is a local receiver, not a vendor, so no real side effect was produced.
4. **Verifier review: not closed.** The verifier's own suite passes, 103 of 103. That shows its claims reproduce. It is not an independent review.

**Results**

| Measurement                             | Value                                        |
| --------------------------------------- | -------------------------------------------- |
| `examples/04-verified-execution/run.ts` | exit 0. Scenarios 1 to 5 as described above. |
| Verifier `npm test`                     | 103 tests, 103 pass, 0 fail                  |

**Checks not run**

- Production key export from KMS: no AWS access.
- Out-of-band fingerprint comparison: needs the owner or operator.
- A connector call to a real vendor.
- An independent review of the verifier.

**Survivor classification:** not applicable.

**Open items**

1. Export the production public key from KMS and publish its fingerprint.
2. Compare that fingerprint through a second channel, as the verifier README requires.
3. Run one real vendor connector call, and check its side effect.
4. Arrange an independent review of `parmana-verifier`.

Evidence: `docs/assurance/evidence/2026-11-27-e2e-runtime/example-04-gateway-to-connector.log` and `verifier-own-tests.log`. Neither contains a private key.

**Phase status change:** none.

### 2026-12-06: refund record checked by the independent verifier, and its limits

- **Command:**
  - `PARMANA_KEY_DIR=<examples/04-verified-execution/.keys> PARMANA_POLICY_DIR=./fixtures/policies npx tsx examples/tutorials/129-payment-refund-stand-in-source/end-to-end.ts`, with the trust record for `refund-001` exported after `verify`, `generateReceipt` and `replay`.
  - `node bin/parmana-verify.mjs record.json trust.json --trust-anchor anchor.pem` and the same against `record-tampered.json` (verifier repo, commit `55eac81`).
  - Trust file: one key (`default`, Ed25519). Signed with a separate anchor key (`openssl pkeyutl -sign -rawin`). The key fingerprint came from the verifier's `key-fingerprint` command.
- **Runtime:** Node v24.23.0, Linux container.
- **Commit tested:** core `4e14fbe` (adds `end-to-end.ts`). Verifier `55eac81`.
- **Branch:** `claude/refund-verifier-limits-2026-12-06`
- **Run by:** session (Claude Code), at the owner's direction
- **Evidence:** `docs/assurance/evidence/2026-12-06-refund-verifier/`. Public material only: the record, the tampered copy, the trust file and its signature, the anchor public key, the receipt and replay responses, and `verifier-output.txt`. No private key is included.

**Results**

| Check                                                         | Result                                                                                                      |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| End-to-end refund (`refund-001`): runtime `verify`            | `VERIFIED`                                                                                                  |
| `replay` on the stored record                                 | `verified: true`                                                                                            |
| Verifier on the exported record                               | `valid: true`, exit 0. `trustRecordHash` and `signatures` pass. `correspondence: passed` for one execution. |
| Verifier on the record with the amount changed (5000 to 6000) | `valid: false`, exit 1. `trustRecordHash` and `signatures` fail. `correspondence` still reports `passed`.   |

The correspondence result on the tampered record is the finding this entry records. The verifier's README says to read `correspondence` together with `valid`. A reader who looks at `correspondence` alone sees `passed` on a record whose signatures fail.

**Checks not run**

- Independent review of `parmana-verifier`.
- Out-of-band comparison of the key fingerprint. The key was generated in the same session that computed its fingerprint, so this run does not show that the key belongs to Parmana.
- A production signing key (KMS). No AWS access in this session.
- A real Razorpay call. The `razorpay` payment source is a stand-in, so the record holds the stand-in's answer.

**Limits of what the verifier shows** (from the verifier's README and this run)

- `verifications` and `receipts` are added after signing and are not covered by the signatures.
- The verifier does not confirm that the action was carried out.
- It does not check the policy the record cites, the approval decision logic, or the state of any business system.

**Open items**

1. Raise the correspondence result on an invalid record with the verifier's owner, as an issue on `pavancharak/parmana-verifier`. Decide whether `correspondence` should report `not_checked` when `valid` is false.
2. Compare the test key's fingerprint through a second channel before any claim about key ownership.
3. Arrange an independent review of `parmana-verifier`.
4. Repeat the check with a production-like key, once KMS access is available.
5. Run one real Razorpay refund, with its side effect checked, before any claim about the Razorpay path.

**Phase status change:** none.

### 2026-12-06: correction to the refund-verifier entry above

- **Correction:** the entry above says the refund record came from `razorpay-refund` 1.1.0. That policy is retired (it lives under `fixtures/` and `tests/architecture/live-policies-only-in-use.test.ts` lists it as retired). The record was produced by the earlier version of `end-to-end.ts`, which read the fixture. The verifier results for that record stand: they show the checks work on that record. They do not show the live policy was exercised.
- **Live-policy run:** `PARMANA_KEY_DIR=<examples/04-verified-execution/.keys> PARMANA_POLICY_DIR=./policies npx tsx examples/tutorials/129-payment-refund-stand-in-source/end-to-end.ts` on core commit `7c360cb`, Node v24.23.0. Policy `payment-refund` 1.0.0. Result: exit 0. One refund released. Refusals 2a to 2e refused, and no refusal released to the connector. Receiving side: replay 403, tamper 403, direct call 401. Gateway: modified amount `valid: false`, `businessTransactionHashMatches: false`. Verify `VERIFIED`. Replay `verified: true`.
- **Not regenerated:** the record and trust file under `docs/assurance/evidence/2026-12-06-refund-verifier/` are still from the retired-policy run. A new record from the live policy has not been exported and checked.
- **Phase status change:** none.

### 2026-12-06: D33 item 4 (uncertain dispatch stays EXECUTING), runtime unit suite

- **Command:** `npm run build:packages` then `node_modules/.bin/vitest run --root packages/runtime`
- **Runtime:** Node v24.22.3, Vitest v5.1.2, Linux container. Wall time: 2.46 s for the four affected files; the full runtime run was not timed.
- **Commit tested:** `f10f1ad` (branch `claude/d33-implementation`, based on `origin/main` at `c260f03`)
- **Branch:** `claude/d33-implementation`
- **Run by:** session

**Results**

| Measurement                                                                                                               |                    Value |
| ------------------------------------------------------------------------------------------------------------------------- | -----------------------: |
| `npm run build:packages` (exit code)                                                                                      |                        0 |
| Packages stamped                                                                                                          |                       16 |
| Affected runtime files (execution-component-failure, execute-status-failure, reconcile-released-intent, execution-intent) | 4 files, 55 tests passed |
| Full runtime unit suite: test files                                                                                       |                45 passed |
| Full runtime unit suite: tests                                                                                            |       300 passed, 2 todo |

Pre-commit hooks ran gitleaks, eslint and the TypeScript typecheck on the commit; all reported clean.

**Checks not run**

- Full repository `npm test`: not run. The runtime package only.
- Pre-push preflight (`npm run preflight`): not run here. It needs the test database on 127.0.0.1:54329, and Docker is not available in this container.
- Database-backed tests: not run, for the same reason.
- Gateway and execution-control suites: not run. Only the runtime package changed its behaviour, and the runtime depends on execution-control only for `releaseRefusalOf`.
- Post-dispatch failure (evidence build or attach failing after the connector succeeded): no test added yet. The behaviour is by code reading only.

**Open items**

1. Add a test for an error after the connector succeeded (evidence build or attach throws), asserting the execution stays `EXECUTING`.
2. Confirm reconciliation can resolve an execution left in `EXECUTING` by this change. The existing reconcile tests were not extended.
3. Push `f10f1ad` through the pre-push preflight, then open the PR. The commit is unsigned: the signing key file on this machine is empty.

**Phase status change:** none. Phase 1 status unchanged.

### 2026-12-09: Vitest resolves 14 workspace packages to src (PR #940)

- **Commands:** `npm run build:packages`, then `npx vitest run` (baseline on `9d0fda7`, before the change), then `npx vitest run` (after the change). A probe test (`tests/_probe/alias-probe.test.ts`) was run twice and deleted afterward.
- **Runtime:** Node v24.22.3, Vitest 5.1.2, Linux container. Baseline wall time from the console summary: 112.84 s. The after run was not timed.
- **Commit tested:** `ae235aa` (branch `claude/great-dijkstra-s2p32j`, parent `9d0fda7`). Baseline is the parent's `vitest.config.ts`.
- **Branch:** `claude/great-dijkstra-s2p32j`
- **Run by:** session

**Results**

| Measurement                                                                  | Baseline (`9d0fda7`) | After (`ae235aa`) |
| ---------------------------------------------------------------------------- | -------------------: | ----------------: |
| `npm run build:packages` (exit code)                                         |                    0 |                 0 |
| Packages stamped                                                             |                   16 |                16 |
| Test files that did not pass (JSON reporter)                                 |                    8 |                 8 |
| Tests passed (JSON reporter)                                                 |                 4890 |              4890 |
| Tests failed (JSON reporter)                                                 |                    7 |                 7 |
| Failing files, same set before and after                                     |                  yes |               yes |
| Probe: marker present only in `packages/shared/dist/index.js`, alias removed |       visible (fail) |               n/a |
| Probe: same marker, alias in place                                           |                  n/a |     absent (pass) |

The console summary of the baseline run read `Tests 7 failed | 4889 passed | 1 expected fail | 1 skipped | 2 todo`. The JSON reporter counts the expected failure differently; both runs use the JSON figures above.

Five of the eight failing files report `Failed to resolve entry for package "@parmana/sdk"`. The other three were not diagnosed. The `@parmana/sdk` package lives under `typescript/`, so the alias does not cover it.

**Checks not run**

- `npm test`: not run. `npx vitest run` was run directly.
- Full `npm run typecheck` and `npm run build` outside the pre-commit hook: not run separately. The hook ran `build:packages` and the typecheck on the commit and reported clean.
- Database-backed tests: not separately identified in this run.
- Pre-push preflight: ran as part of `git push`, which exited 0. Its output was not recorded in full.

**Open items**

1. Resolve `@parmana/sdk` in the test run, or exclude its tests explicitly with a reason. Tracked as TEST-2 in `docs/assurance/OPEN_ITEMS.md`.
2. Remove the freshness check from `vitest.global-setup.ts`, or keep it as a release-path guard only, once no test depends on `dist/`. Tracked as TEST-1.
3. Alias `api` and `governance-ui`, or give them a `src/index.ts`. Tracked as TEST-1.
4. Re-run `scripts/assurance-test-reach.mjs` after the change. TEST_REACH.md has a dated note.

**Phase status change:** none. Phase 1 status unchanged.

### 2026-12-09: correction to the Vitest alias entry, and full-suite re-run on `9a06fc7`

**Correction (dated note on the entry above, 2026-12-09).** The entry "Vitest resolves 14 workspace packages to src (PR #940)" records seven failing tests and describes the `@parmana/sdk` failures as pre-existing and not addressed. That was wrong. Those failures came from the `typescript/` SDK package not being built when the baseline ran. The pre-commit typecheck builds it (`npm run build --workspace=typescript`), and `npm run build:packages` does not. With it built, the suite passes. The earlier entry is otherwise unchanged. TEST-2 in `docs/assurance/OPEN_ITEMS.md` is closed.

- **Commands:** `npm run build:packages`, then `npx vitest run`
- **Runtime:** Node v24.22.3, Vitest 5.1.2, Linux container. Vitest duration 95.57 s.
- **Commit tested:** `9a06fc7` (branch `claude/great-dijkstra-s2p32j`). `typescript/dist/` was present from the pre-commit build.
- **Run by:** session

| Measurement                | Value                                                  |
| -------------------------- | ------------------------------------------------------ |
| `npm run build:packages`   | exit 0, 16 packages stamped                            |
| Test files                 | 533 passed, 1 skipped (534)                            |
| Tests                      | 4948 passed, 1 expected fail, 1 skipped, 2 todo (4952) |
| Tests failed               | 0                                                      |
| `npx vitest run` exit code | 0                                                      |

**Checks not run:** `npm test`; the pre-push preflight was not re-run for this entry (it ran on push, which exited 0).

**Phase status change:** none.

### 2026-12-09: policy version 2 decision path, idempotency keys and approval tests

- **Commands:** `npm run build:packages`; `npx tsc --noEmit -p tsconfig.json`; in `packages/api`: `npx vitest run tests/unit/policy-v2 tests/integration/policy-v2-concurrent-decisions.integration.test.ts tests/integration/policy-v2-idempotency.integration.test.ts tests/integration/policy-v2-approval-flow.integration.test.ts`; in `packages/policy`: `npx vitest run tests/integration/policy-v2 tests/unit/policy-v2`. Database tests with `TEST_DATABASE_URL` and `PARMANA_REQUIRE_DATABASE=1` set to a local Postgres 16 with every migration applied.
- **Runtime:** Node v24.23.0, Vitest 5.1.2, Linux 6.18.44. api policy v2 run 4 s wall; policy policy v2 run 3 s wall.
- **Commit tested:** `87b98a01` (branch `ccr-36c9ae6f-4kohic`).
- **Run by:** session

| Measurement                     | Value                             |
| ------------------------------- | --------------------------------- |
| `npm run build:packages`        | exit 0                            |
| `tsc --noEmit -p tsconfig.json` | exit 0                            |
| api policy v2 test files        | 18 passed (18)                    |
| api policy v2 tests             | 135 passed, 1 expected fail (136) |
| policy policy v2 test files     | 26 passed (26)                    |
| policy policy v2 tests          | 271 passed (271)                  |
| Skipped                         | 0 in both runs                    |

**Observation on the first run.** The first run of the api suites failed in the three database files with `ECONNREFUSED 127.0.0.1:5433`. The local Postgres cluster was not running; its PID file was stale. The cluster was restarted, the four policy v2 tables were confirmed present, and the suites were run again. The results above are from the second run. No code change was made between the two.

**Checks not run**

- `npm test` (full repository): not run. The policy v2 suites were run directly.
- `npm run typecheck`: not run as a script; `tsc --noEmit -p tsconfig.json` was run instead, with exit 0.
- Mutation testing: not run. Two manual mutation checks were run and are recorded here, not as scores: removing the retry (the barrier test fails with the expected conflict) and disabling nonce recording (all four Postgres approval tests fail).

**Survivor classification:** 0 of 0 classified. No mutation testing tool was run.

**Open items**

1. Idempotency key retention, owner decision. `docs/assurance/OPEN_ITEMS.md` V2-1.
2. Serialise decisions per held action in place of the retry. V2-2.
3. SDK support for `Idempotency-Key` on policy version 2 decisions. V2-3.
4. Full repository `npm test` on pull request #943. V2-4.

**Phase status change:** none.

### 2026-12-09: policy version 2 open items V2-1 to V2-4 closed, full suite, SDK tests

- **Commands:** `npm run build:packages`; `npx tsc --noEmit -p tsconfig.json`; `npx prettier --check` on every changed `.ts`, `.md`, `.yaml` and `.json` file; `npm run openapi`; `npm run generate:build-book-reference`; `npx vitest run tests/architecture/build-book-reference-up-to-date.test.ts` (repository root); `npm test` (repository root, with `TEST_DATABASE_URL`, `DATABASE_URL`, `ALLOW_LIVE_SUPABASE=1` and `PARMANA_REQUIRE_DATABASE=1` set in the same shell command, against a local Postgres 16 with every migration applied); `python -m pytest -q` in `python/`; `npx vitest run test/PolicyV2Api.test.ts` and `npx tsc --noEmit -p tsconfig.json` in `typescript/`.
- **Runtime:** full `npm test` 131 s and 134 s wall in the two runs recorded below. Python suite 23 s. TypeScript SDK test file under 5 s.
- **Commit tested:** `9b5a3a6b` (main, the merge of PR #943) plus the uncommitted working tree of 32 changed paths on branch `ccr-36c9ae6f-4kohic`. The commit that adds this entry is the one that carries the working tree; this entry cannot name its own SHA.
- **Run by:** session

| Measurement                                 | Value                                                  |
| ------------------------------------------- | ------------------------------------------------------ |
| `npm run build:packages`                    | exit 0                                                 |
| `tsc --noEmit -p tsconfig.json` (root)      | exit 0                                                 |
| `prettier --check` on changed files         | all matched files formatted                            |
| `npm test`, first run                       | exit 1: 1 test file failed, 1 test failed              |
| `npm test`, second run (after regeneration) | exit 0: 545 files passed, 1 skipped (546)              |
| `npm test` tests, second run                | 4998 passed, 2 expected fail, 1 skipped, 2 todo (5003) |
| Build-book reference drift test             | 4 passed (4), after regeneration                       |
| Python `pytest -q`                          | 215 passed                                             |
| TypeScript `PolicyV2Api.test.ts`            | 7 passed (7)                                           |
| TypeScript SDK `tsc --noEmit`               | exit 0                                                 |

**First full run failed on a generated document.** `tests/architecture/build-book-reference-up-to-date.test.ts` failed for `docs/site/build-book/reference-sdk.mdx`. The SDK method signatures and the SDK method index changed (the `idempotencyKey` option and the `idempotency_key` argument), so the generated reference no longer matched the code. The test names the fix: `npm run generate:build-book-reference`. It was run, the drift test passed (4/4), and the full suite was run again with exit 0. Both runs are recorded here; the first is not hidden.

**Checks not run**

- Mutation testing: not run for this change. Two manual mutation checks from the earlier entry are not repeated here. In this session the serialisation check was run once: bypassing the capability lock made the ordering test fail (event order `read, read, ...`). The Postgres approval race test still passed with the lock bypassed, so it proves exactly-once nonce spending but not serialisation. This is a recorded limitation, not a score.
- Survivor classification: 0 of 0 classified. No mutation tool was run.
- Python and TypeScript SDK mutation runs: not run.

**Survivor classification:** 0 of 0 classified.

**Open items**

1. Idempotency key retention of 24 hours is an engineering default, not an owner decision. The owner must confirm it or set another value. `docs/assurance/OPEN_ITEMS.md` V2-1.
2. The Postgres approval race test does not by itself prove serialisation. Serialisation is covered by the ordering assertions in `policy-v2-concurrent-decisions.integration.test.ts`. `docs/assurance/OPEN_ITEMS.md` V2-2.
3. The changes are committed and pushed to `ccr-36c9ae6f-4kohic` (this entry's commit, pushed as a new branch). PR #943 is already merged, so no new pull request is opened unless asked. V2-3 and V2-4 are closed by the code and documentation in that commit. The commit's signature could not be verified locally: `gpg.ssh.allowedSignersFile` is not configured and `/home/claude/.ssh/commit_signing_key.pub` is empty.

**Phase status change:** none.

### 2026-12-09: Postgres serialisation proof for policy version 2 decisions

- **Commands:** `npx vitest run tests/integration/policy-v2-concurrent-decisions.integration.test.ts` in `packages/api` (before and after the mutation check); `npm run build:packages`; `npx tsc --noEmit -p tsconfig.json`; `npx prettier --check` on the changed test file; `npm test` at the repository root, with `TEST_DATABASE_URL`, `DATABASE_URL`, `ALLOW_LIVE_SUPABASE=1` and `PARMANA_REQUIRE_DATABASE=1` set in the same command, against a local Postgres 16.
- **Runtime:** full `npm test` 124 s wall. The concurrency test file was run twice, and the mutation run is a separate run.
- **Commit tested:** `c9fd4c80` plus the uncommitted change to `packages/api/tests/integration/policy-v2-concurrent-decisions.integration.test.ts`. This entry's commit carries that change.
- **Run by:** session

| Measurement                                                    | Value                                                  |
| -------------------------------------------------------------- | ------------------------------------------------------ |
| Concurrency test file, with the lock                           | 2 passed (2)                                           |
| Mutation: advisory lock removed from `withCapabilityLock`, run | 1 failed, 1 passed (2); `expected true to be false`    |
| `packages/policy/src/v2/persistence.ts` after the mutation run | restored byte-for-byte, rebuilt, exit 0                |
| `tsc --noEmit -p tsconfig.json`                                | exit 0                                                 |
| `prettier --check` on the changed test file                    | passes                                                 |
| `npm test`, full repository                                    | exit 0: 545 files passed, 1 skipped (546)              |
| `npm test` tests                                               | 4999 passed, 2 expected fail, 1 skipped, 2 todo (5004) |

**What the new test covers.** The earlier concurrency test sends both requests through one store, so the in-process queue serialises them and the Postgres advisory lock is never exercised. The new test holds `policy-v2-decision:<capability>` from a second connection, which stands in for another process, and asserts that `withCapabilityLock` waits until that lock is released. It covers only the advisory lock. It does not start two separate Node processes, so cross-process behaviour on real processes is still not run.

**Limitation.** The module-level queue is shared by every store in one Node process, so two stores in one test process cannot isolate the advisory lock. That is why the test holds the lock from a connection directly.

**Checks not run**

- Cross-process test with two Node processes: not run.
- Mutation runs for the Python and TypeScript SDKs: not run.
- Survivor classification: 0 of 0 classified. No mutation tool was run.

**Survivor classification:** 0 of 0 classified.

**Open items**

1. Idempotency key retention of 24 hours still needs the owner's decision. `docs/assurance/OPEN_ITEMS.md` V2-1.
2. Two-process serialisation test is not written. The advisory lock is now proven by the test above, but not across real processes.

**Phase status change:** none.

### 2026-12-09: cross-process serialisation tests for policy version 2 decisions

- **Commands:** `npx vitest run tests/integration/policy-v2-concurrent-decisions.integration.test.ts` in `packages/api`, before and after the mutation check; `npm run build:packages`; mutation: the `pg_advisory_lock` and `pg_advisory_unlock` calls in `packages/policy/src/v2/persistence.ts` (`withCapabilityLock`) replaced by no-ops, then `npm run build:packages` and the same test file, then the source restored from a backup and rebuilt; `npx tsc --noEmit -p tsconfig.json`; `npx prettier --check` on the changed files; `npm test` at the repository root, with `TEST_DATABASE_URL`, `DATABASE_URL`, `ALLOW_LIVE_SUPABASE=1` and `PARMANA_REQUIRE_DATABASE=1` set in the same command, against a local Postgres 16.
- **Runtime:** full `npm test` 142 s wall. The concurrency file ran in about the same time as the earlier runs; the mutation run waited the 30-second poll limit in the lock test that failed.
- **Commit tested:** `45b05f20` plus the uncommitted changes to `packages/api/tests/integration/policy-v2-concurrent-decisions.integration.test.ts`, the new `packages/api/tests/helpers/policy-v2-worker.ts`, and `docs/assurance/OPEN_ITEMS.md`. This entry's commit carries those changes.
- **Run by:** session

| Measurement                                                      | Value                                                                              |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Concurrency file, with the lock                                  | 4 passed (4)                                                                       |
| Mutation: advisory lock removed; in-process test                 | fails: `expected true to be false`                                                 |
| Mutation: advisory lock removed; cross-process lock test         | fails: `condition not met within 30000 ms` (no second process queued on the lock)  |
| Mutation: advisory lock removed; cross-process two-decision test | passes (the end state is still correct, so this test does not prove serialisation) |
| Source after the mutation run                                    | restored byte-for-byte, rebuilt, exit 0                                            |
| `tsc --noEmit -p tsconfig.json`                                  | exit 0                                                                             |
| `prettier --check` on the changed files                          | passes                                                                             |
| `npm test`, full repository                                      | exit 0: 545 files passed, 1 skipped (546)                                          |
| `npm test` tests                                                 | 5001 passed, 2 expected fail, 1 skipped, 2 todo (5006)                             |

**What closed.** The open item from the previous entry, "two-process serialisation test not written", is closed. Two tests now run decisions in separate OS processes, using `packages/api/tests/helpers/policy-v2-worker.ts`:

- A worker process waits while this test holds the advisory lock. The test first waits until `pg_locks` shows the worker queued on the lock, so a pass cannot come from the worker not having started. This test proves serialisation across processes.
- Two worker processes decide the same request at once. Both report no commit conflicts, and the database ends with one review item, one review claim and two evidence records. This test proves correct final state across processes. It does not prove serialisation, because the mutation run passed it.

**Checks not run**

- Mutation runs for the Python and TypeScript SDKs: not run.
- Survivor classification: 0 of 0 classified. No mutation tool was run.

**Survivor classification:** 0 of 0 classified.

**Open items**

1. Idempotency key retention of 24 hours is an engineering default and still needs the owner's decision. `docs/assurance/OPEN_ITEMS.md` V2-1. This is not closed by a test.
2. The local signature check of the last commits cannot be run here: `gpg.ssh.allowedSignersFile` is not configured and `/home/claude/.ssh/commit_signing_key.pub` is empty. This needs the signing key on the environment, not a code change.

**Phase status change:** none.

### 2026-12-09: SDK mutation checks for the idempotency header, and V2-1 status wording

- **Commands:** mutation of `typescript/src/client/PolicyV2Api.ts`: the `Idempotency-Key` header option replaced by `{}`, then `npx vitest run test/PolicyV2Api.test.ts` in `typescript/`; mutation of `python/parmana/api/policy_v2_api.py`: the header value replaced by `None`, then `python -m pytest -q tests/test_policy_v2_api.py` in `python/`. Each source file was restored from a backup, and the restore was confirmed with `cmp`.
- **Runtime:** under 30 s for each pair of runs.
- **Commit tested:** `f2121124` plus the change in this commit, which touches only `docs/assurance/OPEN_ITEMS.md` (V2-1 wording) and the documentation records. No code changed in this entry.
- **Run by:** session

| Measurement                                 | Value                                                                            |
| ------------------------------------------- | -------------------------------------------------------------------------------- |
| TypeScript mutation (header dropped)        | 1 failed, 6 passed (7): `sends an idempotency key as the Idempotency-Key header` |
| Python mutation (header value `None`)       | 1 failed, 7 passed: `test_decide_sends_the_idempotency_key_as_a_header`          |
| Both sources restored, confirmed with `cmp` | yes                                                                              |

**What closed.** The open item "SDK mutation runs not run" from earlier entries is closed for the idempotency header: each SDK's targeted test fails when its header is removed.

**V2-1 wording.** The register said "Closed" for the 24-hour key retention. That overstated it: the window is an engineering default. The row now reads "Closed in engineering; owner sign-off pending." The owner's decision is still needed, and this run did not close it.

**Checks not run**

- Full `npm test` in this step: not run, since no code changed in this entry. The last full run is in the entry dated 2026-12-09 (cross-process serialisation tests).
- Mutation checks beyond the header for the SDKs: not run.
- Survivor classification: 0 of 0 classified. No mutation tool was run.

**Survivor classification:** 0 of 0 classified.

**Open items**

1. Owner sign-off on the 24-hour idempotency key retention (V2-1). This is an owner decision.
2. Local signature verification of commits needs the signing key on the environment.

**Phase status change:** none.

### 2026-12-09: commit signature verification, checked on GitHub

- **Command:** `gh api "repos/pavancharak/parmana-core/commits/<sha>" --jq '.commit.verification | {verified, reason}'`, for `617e6d1e` (the branch head) and for `9b5a3a6b` (the merged PR #943 commit).
- **Runtime:** under 5 s for both calls.
- **Commit tested:** `617e6d1e`, and `9b5a3a6b` for comparison.
- **Run by:** session

| Commit     | GitHub `verified` | GitHub `reason` |
| ---------- | ----------------- | --------------- |
| `617e6d1e` | true              | valid           |
| `9b5a3a6b` | true              | valid           |

**What closed.** The open item "local signature verification of commits needs the signing key" is closed by GitHub's verification. GitHub checks the signature against the account's registered keys, so it does not depend on this machine.

**Still not possible here.** `git log --show-signature` cannot verify locally: `gpg.ssh.allowedSignersFile` is not configured, and `/home/claude/.ssh/commit_signing_key.pub` is empty. The repository holds no trusted signing key, so a local check could only confirm that the signature matches the key embedded in it. That would not prove the key is trusted, so it was not run. The local check is a convenience only; GitHub's result is the record.

**Checks not run**

- A local signature check: not run, for the reason above.
- No code changed in this entry, so no test run.

**Survivor classification:** 0 of 0 classified.

**Open items**

1. Owner sign-off on the 24-hour idempotency key retention (V2-1). This is an owner decision. `docs/assurance/OPEN_ITEMS.md` V2-1.

**Phase status change:** none.

### 2026-12-09: owner decision on policy v2 idempotency key retention (D36)

- **Command:** none. Decision recorded in `docs/ASSURANCE_DECISIONS.md` as D36.
- **Commit tested:** none; no code changed. Records only.
- **Run by:** session, from the owner's answer in the session.

| Item | Result                                                                     |
| ---- | -------------------------------------------------------------------------- |
| V2-1 | Closed by D36. Owner decision: keep 24 hours (`IDEMPOTENCY_RETENTION_MS`). |

**What the decision covers.** The retention window only. Options considered were 24 hours, 7 days and 1 hour. The owner chose to keep 24 hours.

**Checks not run.** No test run: no code or behaviour changed.

**Survivor classification:** 0 of 0 classified.

**Open items.** None from V2 remain open in `docs/assurance/OPEN_ITEMS.md`.

**Phase status change:** none.

### 2026-12-09: mutation runs on the idempotency logic, and the remaining "not run" items

- **Commands:** for each mutation, the source was changed, the targeted test files were run, and the source was restored from a backup and confirmed with `cmp`. The test files were `packages/api/tests/unit/policy-v2-idempotency.test.ts` and `packages/api/tests/integration/policy-v2-idempotency.integration.test.ts`, run with `npx vitest run` in `packages/api` against a local Postgres 16 with `TEST_DATABASE_URL` and `PARMANA_REQUIRE_DATABASE=1` set. The expiry mutation needed `npm run build:packages`, run before and after.
- **Runtime:** under 1 minute for each run.
- **Commit tested:** `d2d2dfca`. No source code changed in this entry; the mutations were reverted.
- **Run by:** session

| Mutation (reverted after the run)                                                  | Result                                                                             |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| M1: request-hash check removed (`requestHash !== ...` made false)                  | 3 failed, 12 passed (15): the same key with a different request is not refused     |
| M2: stored-response replay removed (`prior !== undefined` made false)              | 8 failed in the integration file, plus the unit replay tests: retries decide again |
| M3: expiry filter removed from `findDecision` (`expires_at > $3` made always true) | 1 failed, 14 passed (15): `frees a key once its window has passed` (database test) |

**Why M3 is caught only by the database test.** The unit test uses an in-memory store, which implements expiry itself, so removing the SQL filter does not affect it. The database test changes `expires_at` in Postgres and reads it back through the filter. That is the only test that covers the SQL.

**Sources.** `packages/api/src/policyV2/policyV2Decisions.ts` and `packages/policy/src/v2/persistence.ts` were restored and confirmed identical to their backups, and `npm run build:packages` was rerun after the restore.

**The "not run" items from earlier entries, now answered:**

- _Local signature check._ Still not possible here: no trusted signing key on this machine. GitHub's verification of `617e6d1e` and `9b5a3a6b` (both `valid`) is the record, as in the entry dated 2026-12-09 (commit signature verification).
- _Mutation runs beyond the SDK header._ Done for the request-hash check, the stored-response replay and the expiry filter (above). Earlier done: the advisory lock (in-process and cross-process), and the SDK header in TypeScript and Python.
- _Survivor classification._ Still 0 of 0 classified. No mutation tool was run; these were manual single-line mutations, recorded as such and not as a mutation score.

**Checks not run**

- Mutation of the nonce spend ordering (the approval nonce spent before commit, the PR #943 regression): not run in this entry.
- Mutation of the review-identity unique index: not run.
- Full `npm test`: not run in this entry; the last full run is in the entry dated 2026-12-09 (cross-process serialisation tests), which passed with 5,001 tests.

**Survivor classification:** 0 of 0 classified.

**Open items**

1. Nonce ordering and review-identity mutations, listed above as not run.

**Phase status change:** none.

### 2026-12-09: mutation runs on nonce recording and review identity (closes the open items of the entry above)

- **Commands:** for each mutation, the source was changed, the targeted tests were run with `npx vitest run` in `packages/api` against a local Postgres 16 (`TEST_DATABASE_URL`, `PARMANA_REQUIRE_DATABASE=1`), and the source was restored from a backup and confirmed with `cmp`. The M4 mutation needed `npm run build:packages` before and after, since it changes the policy package.
- **Test files:** `tests/unit/policy-v2-approval-flow.test.ts`, `tests/unit/policy-v2-decisions.test.ts`, `tests/integration/policy-v2-approval-flow.integration.test.ts`, `tests/integration/policy-v2-concurrent-decisions.integration.test.ts`.
- **Runtime:** under 2 minutes for each run.
- **Commit tested:** `a6ec5aa7`. The mutations were reverted; no source code changed in this entry.
- **Run by:** session

| Mutation (reverted after the run)                                                                     | Result                                                                                                         |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| M4: nonces are not recorded at commit (`recordNonces` call in `persistence.ts` made a no-op)          | 4 failed, 19 passed (23): all four Postgres approval tests, including the replay refusal and the race          |
| M5: review identity reuse removed (`item.identity === identity` made false in `policyV2Decisions.ts`) | 2 failed, 21 passed (23): the two-decision concurrency test and the two-process test check for one review item |

**Why the unit tests pass under M4.** The in-memory store records nonces through its own ledger, not through the commit's nonce list, so removing the Postgres recording does not affect it. The Postgres approval tests are the ones that catch it, which is why they are the only ones that fail.

**Sources.** Both files were restored and confirmed identical to their backups. `npm run build:packages` was rerun after the M4 restore.

**Closed from the entry above.** The two items it listed as not run are now run: nonce recording at commit (M4) and review identity (M5). Both are caught by the tests named above.

**Still not done.** The "approval nonce spent before commit" regression from PR #943 is not a separate mutation here. M4 removes the commit-time recording, which is the path that spends the nonce. A mutation that spends the nonce during the check, before commit, has not been run.

**Survivor classification:** 0 of 0 classified. These are manual single-line mutations, not a mutation score.

**Checks not run**

- The pre-commit nonce spend mutation described above: not run.
- Full `npm test`: not run in this entry; the last full run is the one dated 2026-12-09 for the cross-process serialisation tests (5,001 tests passing).

**Open items**

1. The pre-commit nonce spend mutation, listed above.

**Phase status change:** none.

### 2026-12-09: mutation run for the pre-commit nonce spend (closes the last open item of the entries above)

- **Commands:** `packages/policy/src/v2/sourceAnswer.ts`: `DeferredNonceStore.consume` changed to also spend the nonce in the ledger at check time, before commit (first unguarded, then guarded so only a ledger that has `consume` spends). `npm run build:packages` before and after. Then `npx vitest run tests/integration/policy-v2-approval-flow.integration.test.ts tests/unit/policy-v2-approval-flow.test.ts` in `packages/api` against a local Postgres 16. The source was restored from a backup, rebuilt, and confirmed with `cmp`.
- **Runtime:** under 1 minute for each run.
- **Commit tested:** `a4130832`. The mutation was reverted; no source code changed in this entry.
- **Run by:** session

| Mutation (reverted after the run)                                      | Result                                                                                                                                                                                                                           |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M6: nonce spent at check time, before commit (unguarded, then guarded) | 8 failed in both runs (the same list): including `keeps an approval unspent when the first try is refused before it commits` and `keeps the approval unspent when a commit is refused before it writes, so the retry can use it` |

**What the result shows.** The regression is caught. The approval tests that check an unspent approval after a refused commit fail, and so do the approval tests that spend once and refuse a replay.

**Caveat on isolation.** The guard was meant to change only the Postgres path, but the in-memory ledger also has a `consume` method, so it spends at check time as well. Both guarded and unguarded runs fail the same eight tests, so the failures come from the behaviour change in both stores, not from a bug in the guard. The result therefore does not isolate the Postgres path alone; the two approval test files together catch the regression.

**Closed from the entries above.** The "pre-commit nonce spend" mutation is now run. With it, every mutation listed as not run in the 2026-12-09 entries is run.

**Sources.** `packages/policy/src/v2/sourceAnswer.ts` was restored and confirmed identical to its backup; `npm run build:packages` was rerun.

**Survivor classification:** 0 of 0 classified. These are manual single-line mutations, not a mutation score.

**Checks not run**

- Full `npm test`: not run in this entry. No code changed; the last full run is dated 2026-12-09 (cross-process serialisation tests), with 5,001 tests passing.

**Open items**

None from the lists in the 2026-12-09 entries remain open. The retention decision is D36.

**Phase status change:** none.

### 2026-12-09: empty tutorial policy file removed, and a guard for policy files in examples and fixtures

- **Commands:** `npx vitest run tests/unit/example-policy-files.test.ts` in `packages/policy` (before and after a deliberate empty-file check); `npx tsx examples/tutorials/04-policy-router/run.ts`; `npx prettier --check` on the changed files; `npm test` at the repository root, with the database variables set in the same command.
- **Runtime:** full `npm test` 149 s wall.
- **Commit tested:** `cea7ebcb` plus the changes in this commit.
- **Run by:** session

| Measurement                                              | Value                                                                       |
| -------------------------------------------------------- | --------------------------------------------------------------------------- |
| `examples/tutorials/04-policy-router/policy.json` before | 0 bytes; not read by the tutorial (`run.ts` loads from `fixtures/policies`) |
| Guard test, with the empty file recreated                | 1 failed, 38 passed (39): `policy.json is a non-empty JSON object` fails    |
| Guard test, after the file is removed                    | 38 passed (38)                                                              |
| Tutorial 04 run                                          | exit 0                                                                      |
| `npm test`, full repository                              | exit 0: 546 files passed, 1 skipped (547); 5,039 tests passed (5,044 total) |

**What changed.** The empty stray file is removed. The tutorial's README flow said the router reads `policy.json` from its own folder; it reads `fixtures/policies/<policyId>/<version>/policy.json`, and the README now says so. A new test checks that every `policy.json` under `examples/` and `fixtures/` is a non-empty JSON object, so an empty or broken file now fails the suite.

**Deliberately not changed.**

- `examples/tutorials/01-hello-world/policy.json` uses the older `name`/`version` shape. A path-traversal regression test relies on it being real, valid JSON with that shape, so changing it would weaken that test.
- `examples/scenarios/expense-approval/policy.json` and `examples/scenarios/purchase-order/policy.json` use the older shape. They are used by the scenario scripts. Their shape is part of the v1 migration (see `docs/internal/design/POLICY-V1-TO-V2-MIGRATION.md`), so they are left for that work.

**Checks not run**

- Survivor classification: 0 of 0 classified. No mutation tool was run.

**Survivor classification:** 0 of 0 classified.

**Open items**

1. The two older-shape scenario policies and the three older-shape example policies are handled by the v1 migration plan, not here.

**Phase status change:** none.

### 2026-12-09: example runner selection, example README commands, and a correction to the migration inventory

- **Commands:** `npm run examples -- expense-approval` before and after the runner change; `npm run example -- <name>` (the command the READMEs gave, to show it does not exist); `npx vitest run scripts/tests/example-docs.test.ts` at the repository root; `npx tsc --noEmit -p tsconfig.json`; `npx prettier --check` on the changed files; `npm test` at the repository root, with the database variables set in the same command.
- **Runtime:** full `npm test` 130 s wall.
- **Commit tested:** `4731f006` plus the changes in this commit.
- **Run by:** session

| Measurement                                                      | Value                                                                       |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run example -- <name>`                                      | fails: `Missing script: "example"`. The script is `examples`.               |
| `npm run examples -- expense-approval`, before the runner change | runs all 117 examples, because the runner ignored its arguments             |
| `npm run examples -- expense-approval`, after the runner change  | runs only `examples/scenarios/expense-approval/run.ts`; exit 0              |
| README commands using the singular `example`                     | 12 files, all changed to `npm run examples --`                              |
| `scripts/tests/example-docs.test.ts`                             | 122 passed (122): no singular command, and every named example exists       |
| `tsc --noEmit -p tsconfig.json`                                  | exit 0                                                                      |
| `npm test`, full repository                                      | exit 0: 547 files passed, 1 skipped (548); 5,161 tests passed (5,166 total) |

**What changed.**

- `scripts/run-examples.ts` runs only the examples whose path contains a name given on the command line. No names runs all of them, as before. An unmatched name exits 1.
- Twelve example READMEs used `npm run example --`, which does not exist. They now use `npm run examples --`.
- `scripts/tests/example-docs.test.ts` fails if a README uses the singular command, or names an example that does not exist.

**Correction to the migration plan (dated; the plan document is corrected too).** The plan said the three older-shape example policies were "not loadable by the v1 schema as written". That was not checked. The two scenario scripts load `fixtures/policies`, not their own `policy.json`, so those copies are not read at all. `examples/tutorials/01-hello-world` does read its own file, and a path-traversal regression test depends on it, so it stays. Whether the older shape loads under the v1 schema is still unchecked.

**Earlier entries.** The entry dated 2026-12-09 for the empty tutorial file says the scenario and older-shape files were "left for the v1 migration" because of their shape. That reason is not supported, as above. The files are left as they are for now, for the reason given in the plan.

**Checks not run**

- Whether the older-shape example files load under the v1 schema: not run.
- Survivor classification: 0 of 0 classified. No mutation tool was run.

**Survivor classification:** 0 of 0 classified.

**Open items**

1. Decide whether the unused `policy.json` copies under `examples/scenarios/` should be removed (see the migration plan, open item 4).

**Phase status change:** none.

### 2026-12-09: unused scenario policy copies removed

- **Commands:** `grep` across the repository for the two scenario `policy.json` paths and for `policy.json` under `examples/scenarios` and `examples/shared`; `npm run examples -- expense-approval` and `npm run examples -- purchase-order` after the deletion; `npm test` at the repository root, with the database variables set in the same command.
- **Runtime:** full `npm test` 147 s wall.
- **Commit tested:** `f7735cc1` plus the changes in this commit.
- **Run by:** session

| Measurement                                                        | Value                                                                       |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| References to the two scenario `policy.json` paths before deletion | none. Scripts and the shared approval helper read `fixtures/policies`.      |
| `npm run examples -- expense-approval` after deletion              | exit 0                                                                      |
| `npm run examples -- purchase-order` after deletion                | exit 0                                                                      |
| `npm test`, full repository                                        | exit 0: 547 files passed, 1 skipped (548); 5,159 tests passed (5,164 total) |

**What changed.** `examples/scenarios/expense-approval/policy.json` and `examples/scenarios/purchase-order/policy.json` are deleted. Their rows in the two scenario READMEs' file tables are removed. The migration plan's open item is marked done.

**Test count.** The count is 2 lower than the entry before this one (5,161). The policy-file guard test has one case per `policy.json`, so deleting two files removes two cases. No test was removed.

**Checks not run**

- Survivor classification: 0 of 0 classified. No mutation tool was run.

**Survivor classification:** 0 of 0 classified.

**Open items**

None from this change. The v1-to-v2 migration remains open, as recorded in `docs/internal/design/POLICY-V1-TO-V2-MIGRATION.md`.

**Phase status change:** none.

### 2026-12-09: read-only export script for v1 policies

- **Commands:** `DATABASE_URL=<test database> npx tsx scripts/export-v1-policies.ts --out <file>` after inserting two rows with a test-only name (`export-check`), then deleting them; a write attempted inside the script's read-only transaction; `npx vitest run scripts/tests/export-v1-policies.test.ts`; `npx tsc --noEmit -p tsconfig.json`; `npx prettier --check`; `npm test` at the repository root, with the database variables set in the same command.
- **Runtime:** full `npm test` 132 s wall.
- **Commit tested:** `725969ca` plus the changes in this commit.
- **Run by:** session

| Measurement                                           | Value                                                                       |
| ----------------------------------------------------- | --------------------------------------------------------------------------- |
| Write attempted in the script's read-only transaction | refused: `cannot execute INSERT in a read-only transaction`                 |
| Export against the test database                      | exit 0; 2 versions for 1 policy name written to the file                    |
| Test-only rows afterwards                             | deleted (2 rows)                                                            |
| `summarise` unit tests                                | 2 passed (2)                                                                |
| `tsc --noEmit -p tsconfig.json`                       | exit 0                                                                      |
| `npm test`, full repository                           | exit 0: 548 files passed, 1 skipped (549); 5,161 tests passed (5,166 total) |

**What changed.** `scripts/export-v1-policies.ts` reads every row of the `policies` table inside a read-only transaction and writes them to the file given with `--out`. It prints one summary line per policy name, with the version count and the latest update, and no policy content. The migration plan's step 1 now gives the command.

**Not checked.** The script has not been run against production. Only the test database was used, with two test-only rows.

**Survivor classification:** 0 of 0 classified. No mutation tool was run.

**Open items**

1. The production export has not been run. It needs someone with production read access.
2. The v1-to-v2 switch needs the owner decision under D31.

**Phase status change:** none.

### 2026-12-09: open items register brought up to date for the policy work

- **Command:** `grep` of `docs/assurance/OPEN_ITEMS.md` for the policy v2 and v1-migration sections; read of the file as it stood on disk.
- **Commit tested:** `39389768` plus the changes in this commit. No code changed.
- **Run by:** session

| Change                                                                        | Result                                                               |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| V2-4 in section 7 cited the earlier run (545 files, 4,997 tests)              | The later run (548 files, 5,161 tests, 2026-12-09) is now cited too. |
| Section 8 added, for the v1-to-v2 migration, which the register did not track | POL-1 to POL-5, each open, with its dependency and owner.            |

**What is not closed here.** The rest of the register (sections 1 to 6) belongs to other workstreams. Most of its open items need an owner decision, AWS access, or a production change, and none could be closed from this session. They were not changed.

**Checks not run**

- Full `npm test`: not run for this entry, since no code changed. The last run is the one in the entry above (548 files, 5,161 tests).

**Survivor classification:** 0 of 0 classified.

**Open items**

1. POL-1 to POL-5 in section 8 of `docs/assurance/OPEN_ITEMS.md`.

**Phase status change:** none.

### 2026-12-11: evidence index for the pitch (docs/PITCH_EVIDENCE.md)

- **Commands:** `git fetch origin --prune`; `git cat-file -e <sha>^{commit}` for each SHA named in the 27 entries with a session run-by line; `git merge-base --is-ancestor 9b5a3a6b origin/main`; `gh api repos/pavancharak/parmana-core/commits/9b5a3a6b --jq '.commit.verification | {verified, reason}'`; `gh api repos/pavancharak/parmana-core/commits/617e6d1e --jq '.sha'`; `git -C parmana-verifier cat-file -t 4eb6dff`; `python3 docs/pitch-evidence/index_entries.py`.
- **Runtime:** under one minute for the checks above. No test suite was run.
- **Commit tested:** `079d5e9` (the base of this branch). The commit that adds this entry and `docs/PITCH_EVIDENCE.md` cannot name its own SHA.
- **Run by:** session (Claude Code), at the owner's direction

| Measurement                                                     | Value                                                                  |
| --------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Entries with a session run-by line, before this entry           | 27 (26 runs, 1 decision record). With this entry, the script counts 28 |
| Entries naming a commit present in this clone (after fetch)     | 8                                                                      |
| Entries naming a commit not present in this clone (after fetch) | 14 with no match; 3 (rows 8 to 10) with a partial match only           |
| Commit on GitHub, not fetchable into this clone                 | `617e6d1e` (GitHub returned the SHA)                                   |
| `9b5a3a6b` on `origin/main` (ancestor check)                    | yes                                                                    |
| `9b5a3a6b` signature on GitHub                                  | `{"reason":"valid","verified":true}`                                   |
| Verifier commit `4eb6dff` in the local `parmana-verifier` clone | present (`commit`)                                                     |

**What this entry does not do.** It does not reproduce any result in the indexed entries. Re-running the checks named in each entry, at the commit it names, is still needed to confirm those results. The missing commits could not be checked.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. Confirm the missing commits (14 with no match, plus the commit named in each of rows 8 to 10) from a clone or branch that holds them, or record that they are gone.
2. Re-run the entries that name a present commit (rows 1 to 5, 11, 12 and 14 in `docs/PITCH_EVIDENCE.md`) at their named commit, if the pitch needs reproduced results rather than recorded ones.

**Phase status change:** none.

### 2026-12-12: connector attestation, outcome check and idempotency keys

- **Commands:** `npm ci`; `npm run build:packages`; `npx vitest run packages/execution-control packages/execution-gateway packages/api/tests/bootstrap packages/api/tests/unit/bootstrap`; `npx vitest run packages/api`; `npx tsx scripts/run-examples.ts 59-secure-connectors 60-end-to-end-enterprise-execution 81-connector-execution-gateway`; `npx tsc -b`; `npx tsc --noEmit -p tsconfig.json`; `npx tsc --noEmit -p examples/tsconfig.json`; `npx eslint` on the changed files; `git push` to `claude/new-session-7mmv96`, which runs the full preflight (`npm run check && npm run examples`).
- **Runtime:** Node v24.24.0, Linux. Durations were not recorded. Local PostgreSQL 16.15 for the database check, with 75 migrations applied.
- **Commit tested:** `d1d6137` (preflight, push and tutorials). `54ba6ec` was tested on the same branch before it.
- **Branch:** `claude/new-session-7mmv96`
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                                        | Value                                                                                                                                      |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Full preflight at `d1d6137` (push)                 | Passed. Test files: 521 passed, 47 skipped (568). Tests: 5096 passed, 2 expected fail, 179 skipped, 2 todo (5279). All examples completed. |
| `packages/api` vitest run at `54ba6ec`             | 163 files passed, 18 skipped. 1089 tests passed, 2 expected fail, 64 skipped.                                                              |
| Tutorial 60 at `9ee2772` (parent, change reverted) | Failed: "Connector rejected unauthenticated Gateway."                                                                                      |
| Tutorial 60 at `54ba6ec`                           | Failed with the same error.                                                                                                                |
| Tutorial 60 at `d1d6137`                           | Completed. Result: SUCCESS.                                                                                                                |
| Tutorials 59 and 81 at `d1d6137`                   | Completed.                                                                                                                                 |
| Attestation TTL check (scratch script)             | A fresh attestation was accepted. One 61 seconds old was refused.                                                                          |
| Pre-commit (gitleaks, lint, typecheck)             | Clean for `54ba6ec` and `d1d6137`.                                                                                                         |

**Checks not run**

- Mutation testing (Stryker): not run. No mutation run was part of this change.
- Production server boot: not run. The expiry finding is from the code path in `createExecutionControl.ts` and the reproduction above, not from a running production process.
- Live connector calls to a real provider: not run. Every connector in this change is in process or a test double.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. G-125-3: no outcome resolver is registered (`docs/assurance/OPEN_ITEMS.md`, section 2).
2. G-125-E: external connectors (ADR-0013) carry the authorization id in the body, not an `Idempotency-Key` header.
3. G-125-N: a call without a signed authorization sends no `Idempotency-Key`.
4. Tighten the connector check to the request-bound attestation method, which binds it to the authorization id. The connector now checks the per-request attestation but does not yet verify it against the authorization id.

**Phase status change:** none.

### 2026-12-18: domain-agnostic core, production approval of release-with-approval, and archive of refund-signed

- **Commands:**
  - `npx vitest run`, the full suite, at `4882d0d`, as part of the `git push` preflight (`npm run check && npm run examples`). The push was blocked by this run.
  - `npx vitest run scripts/tests/policy-approval-log.test.ts` at `cbb66bf`.
  - `npm run policy-log:verify` at `4882d0d` (container) and at `607f2fd` (owner's Windows checkout).
  - `npx vitest run scripts/tests/verify-governance-dir.test.ts tests/architecture/live-policies-only-in-use.test.ts` on the owner's Windows checkout at `607f2fd`.
  - `npm run policy-log:export` on the owner's Windows checkout at `607f2fd`, with `CI_DATABASE_URL` set to the read-only reader role.
  - `npx tsx packages/cli/src/index.ts approval submit --pending f82625e3-09b9-4312-93c9-fdae64aa8df3 --action approve ...` on the owner's Windows checkout, against the production API.
  - Read-only SQL in the production Supabase project: the approval record, the pending change, and the column types.
  - `npm run build`, which includes the OpenAPI lint, at `4882d0d` (container).
- **Runtime:** container: Node v24.24.0, Linux. Full suite duration 98.98 s. Owner's machine: Windows PowerShell 5.1. Durations not recorded for the owner's runs.
- **Commit tested:** `4882d0d` (full suite and build). `cbb66bf` (archive and governance tests). `607f2fd` (owner's Windows checkout, the same five commits as `4882d0d` with different hashes).
- **Branch:** `claude/sweet-gates-i8a2wq` (five commits, unpushed). `claude/retired-policy-archive` (`cbb66bf`, unpushed). `sweet-gates-patched` (owner's Windows checkout, `607f2fd`).
- **Run by:** session (Claude Code). The owner ran the Windows commands. The checker, Mamta, ran the approval signing and submit on her own machine.

**Results**

| Measurement                                                                                                                           | Value                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full suite at `4882d0d`                                                                                                               | Test files: 564 passed, 4 failed, 1 skipped (569). Tests: 5314 passed, 7 failed, 2 expected fail, 1 skipped, 2 todo (5326). The failing files were the Alignment test file and three governance test files.                                           |
| `policy-approval-log.test.ts` at `cbb66bf`                                                                                            | 20 passed, 1 failed (21). The failing test is "reports policy files with no approval or a different approved content". It fails on the base commit too: the expected order is not the sorted order.                                                   |
| Five new archive tests at `cbb66bf`                                                                                                   | All pass: the archived file hashes to `d0057d68f066219c730b06373b92ff421fe4be72c45631a71ad5fd757b2b573e`; an archived match is accepted; a different hash is refused; an unknown version is refused; a key that is both live and archived is refused. |
| `policy-log:verify` at `4882d0d` (container)                                                                                          | 55 approvals. Chain intact, every signature verifies. `policies/release-with-approval/1.0.0/policy.json` has no approval in the log.                                                                                                                  |
| `policy-log:verify` at `607f2fd` (Windows)                                                                                            | 55 approvals. Chain intact, every signature verifies. The same policy has no approval.                                                                                                                                                                |
| `policy-log:export` at `607f2fd` (Windows)                                                                                            | Refused, nothing written. One database record matches no policy in the repository: `e170aa36-f35d-49ab-a1ca-628ba7d47ba3` (refund-signed 1.0.0).                                                                                                      |
| Approval submit for `f82625e3-09b9-4312-93c9-fdae64aa8df3` (Windows, production API)                                                  | Approved. Status: APPROVED. Earlier attempts: refused with `SAME_ACTOR_CANNOT_APPROVE_OWN_CHANGE` (the proposer's token), then `CHECKER_NOT_IN_SCOPE` (the checker was not in `POLICY_CHANGE_CHECKERS`). Both were fixed by the owner, not by code.   |
| Stored `refund-signed` content, canonical SHA-256 (repository serializer and `PolicyChangeCrypto.hashPolicyContent`)                  | `d0057d68f066219c730b06373b92ff421fe4be72c45631a71ad5fd757b2b573e`, the same from both.                                                                                                                                                               |
| `content_hash_after` of record `e170aa36-f35d-49ab-a1ca-628ba7d47ba3` (read in SQL)                                                   | `d0057d68f066219c730b06373b92ff421fe4be72c45631a71ad5fd757b2b573e`. Equal to the canonical hash above.                                                                                                                                                |
| Hash of the stored `jsonb` as Postgres text (`::text`)                                                                                | Does not match (`false`). Expected: the approval hash is canonical, not textual. The first check used the wrong form, and it was corrected.                                                                                                           |
| `verify-governance-dir` at `607f2fd` (Windows)                                                                                        | 1 of 2 failed: the ledger has no approval for `release-with-approval` 1.0.0 until the export runs.                                                                                                                                                    |
| `live-policies-only-in-use` at `607f2fd` (Windows)                                                                                    | 1 of 2 failed: the owner's checkout holds `policies/payment-refund/`, tracked on another branch. In the container, where that folder is absent, this test passes.                                                                                     |
| Pre-commit (gitleaks, lint, typecheck) at `cbb66bf`                                                                                   | Clean.                                                                                                                                                                                                                                                |
| Earlier in this session, before this entry: OpenAPI lint; production `/health` and `/ready`; connector repository tests; CI smoke key | OpenAPI lint valid with 3 warnings. `/health` and `/ready` return 200. Connector tests: 361 passed, 13 skipped, at `ce40dd2`. A smoke key with no capabilities gets 401 with no key and 400 with an empty body.                                       |

**Checks not run**

- Full suite at `cbb66bf`: not run. The preflight blocks the push at `4882d0d`, and `cbb66bf` changes only governance files and one test file, which were run.
- Export and verify with the archived `refund-signed` record present: not run. The container has no `CI_DATABASE_URL`.
- Re-capture of the server-signed Alignment fixture: not run. It needs a server running this code and the owner's key.
- Python SDK reference generator: not run. `pydoc_markdown` is not installed in the container.
- Production deployment of the schema fix: not run. `main` is unchanged, and the fix has not been merged.
- Mutation testing: not run. No mutation run is part of this change.
- Live connector calls to a real provider: not run.

### 2026-12-17: Node version from `.nvmrc`, preflight and architecture tests

- **Commands:** `npm run build:packages`; `npx vitest run tests/architecture/node-version-pinned.test.ts`; `npm run preflight` (run by the pre-push hook at `e2f6b52f`); the architecture suite on a fresh `main` checkout after `npm run build:packages`.
- **Runtime:** Node v24.22.2 pinned in `.nvmrc`, Linux. Durations were not recorded. Local PostgreSQL 16 on port 55432 with 75 migrations applied (`npx tsx scripts/migrate-database.ts apply`), because the `db-check` Docker step was not available.
- **Commit tested:** `e2f6b52f` (`.nvmrc` change, merged as PR #995). Architecture suite on `main` at `0062b26a`.
- **Branch:** `claude/node-version-from-nvmrc` (merged); `main` for the architecture suite.
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                                                  | Value                                                                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `node-version-pinned.test.ts` at `e2f6b52f`                  | 3 of 3 passed.                                                                                          |
| Architecture suite, fresh `main` after `build:packages`      | 28 files passed. 635 tests passed.                                                                      |
| Earlier architecture run on stale `dist/` (before the build) | 4 tests failed in `openapi-code-samples` and `sdk-docs-match-sdks`. Not reproduced after the build.     |
| Full preflight at `e2f6b52f` (push)                          | Test files: 568 passed, 1 skipped (569). Tests: 5325 passed, 2 expected fail, 1 skipped, 2 todo (5330). |

**Checks not run**

- Mutation testing (Stryker): not run. No mutation run was part of this change.
- Production server boot: not run.
- Live connector calls: not run.
- Assurance-plan runs (`docs/ASSURANCE_TESTING_PLAN.md`): not run. These checks are not assurance runs.
- CI on `main` for the four architecture tests: not observed in this session. The failure was not reproduced locally.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. Owner approves or changes `governance/decisions/2026-12-18-retired-policy-archive.md` and assigns its reference.
2. Export and verify the `f82625e3` approval and the `e170aa36` record with the archive present, then commit the ledger files through a pull request.
3. Alignment fixture re-capture (owner).
4. Push the five commits on `claude/sweet-gates-i8a2wq` and `cbb66bf` after the preflight passes, or the owner decides otherwise.
5. Rotate the PARMANA token that appeared in an earlier terminal output (owner).
6. Rename old names in current documents and code (see `testing/documentation-update-2026-12-18-governance-and-domain-agnostic.md`).
7. Fix or re-decide the expected order in the "reports policy files" test.
8. Owner: review the untracked `infra/parmana-prod-signing/restore.tfplan` and `envelope.json` on the owner's checkout. Neither should be committed.

**Phase status change:** none.

### 2026-12-18: rename of identifiers in the developer portal sources

- **Commands:** `npm run docs:portal`; `npx prettier --check` on the changed sources; `npm run docs:samples`.
- **Runtime:** container, Node v24.24.0, Linux. `docs:samples` ran without a Parmana runtime on `127.0.0.1:3000`.
- **Commit tested:** not yet committed when these checks ran. The working tree was based on `cbb66bf`.
- **Branch:** `claude/retired-policy-archive`.
- **Run by:** session (Claude Code).

**Results**

| Measurement                 | Value                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------- |
| `docs:portal`               | Wrote 44 pages.                                                                       |
| Prettier on changed sources | All pass.                                                                             |
| `docs:samples`              | 182 blocks: 37 pass, 55 context, 70 dependency, 8 syntax, 12 fail, 0 timeout, 0 live. |

**Checks not run**

- Governed-quickstart examples against a server: not run. No server in the container.
- TypeScript example files: not type-checked in this pass.
- Baseline `docs:samples` on the unchanged tree: not run. The failures listed are in `.mdx` files that this change does not touch.

1. Confirm in CI that the four architecture tests pass on `main` without a stale `dist/`.
2. Vercel Node.js version is still set outside `.nvmrc`. The owner sets it to `24.x` in the dashboard (operator runbook NODE-VERSION (private repository), section 3).

**Phase status change:** none.

### 2026-12-17: kill switch closes open reviews and their alerts

- **Commands:** `npx vitest run packages/policy/tests/unit/review-kill-switch.test.ts packages/api/tests/unit/killswitch-trip-hook.test.ts packages/api/tests/unit/close-open-reviews.test.ts`; `npx vitest run packages/policy packages/api/tests/unit v2-kill-switch kill-switch-release-window postgres-kill-switch` (the last three are integration files under `packages/api/tests/integration`); typecheck; Prettier `--check` on the changed files; pre-push preflight at `0450ba41`.
- **Runtime:** Node v24.22.2, Linux. Durations were not recorded. Local PostgreSQL 16 on port 55432 (the same instance as above).
- **Commit tested:** `b9a74047` (review expiry and trip hook) and `0450ba41` (alert closing). Preflight at `0450ba41`.
- **Branch:** `claude/kill-switch-closes-reviews` (PR #996, open, awaiting one approval).
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                                                                                 | Value                                                                                                   |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Unit tests: trip hook, review expiry and close-open-reviews (3 files)                       | 7 passed.                                                                                               |
| `packages/policy` + `packages/api/tests/unit` + kill-switch integration files at `0450ba41` | 189 files passed. 1,710 tests passed, 1 expected fail.                                                  |
| Kill-switch integration, 4 files, against the local Postgres                                | 11 tests passed. Run before the alert-closing commit `0450ba41`, so it does not cover that change.      |
| Typecheck at `0450ba41`                                                                     | Passed.                                                                                                 |
| Prettier `--check` on the changed files                                                     | Passed.                                                                                                 |
| Pre-push preflight at `0450ba41`                                                            | Test files: 571 passed, 1 skipped (572). Tests: 5332 passed, 2 expected fail, 1 skipped, 2 todo (5337). |

**Checks not run**

- Mutation testing (Stryker) on the review expiry and alert closing: not run.
- Production server boot with the kill switch tripped: not run. The behaviour is tested through unit and integration tests, not a running process.
- Live connector calls: not run.
- Kill-switch integration against the final `0450ba41` code: not run. The 11-test run predates the alert-closing commit.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. Owner decides on the remaining names in dated records (`COVERAGE.md`, `FINDINGS.md`, `CHANGELOG.md`) and in the prose heading "Gate vendor payments" (tutorial anchor).
2. `docs:samples` failures in `.mdx` files: owner decides whether to fix them in this line of work.

**Phase status change:** none.

### 2026-12-18: governance ledger, verifier fix and examples, pushed to claude/sweet-gates-i8a2wq

- **Commands:** `npm run check`; `npm run examples`; `npm run check:policy-paths`; `npx vitest run typescript/test/Alignment.test.ts`; `npx vitest run scripts/tests/policy-approval-log.test.ts scripts/tests/verify-governance-dir.test.ts`; `npx vitest run tests/architecture/live-policies-only-in-use.test.ts`; `npm run policy-log:export` and `npm run policy-log:verify` on the owner's checkout.
- **Commit tested:** `6eb506e`. Pushed to `origin/claude/sweet-gates-i8a2wq`.
- **Runtime:** container, Node v24.24.0, Linux (pre-push preflight), local Postgres 16. Export and verify ran on the owner's Windows checkout.

**Results**

| Measurement                     | Value                                                                              |
| ------------------------------- | ---------------------------------------------------------------------------------- |
| Pre-push preflight              | Passed. Tests 5323 passed, 6 expected fail, 1 skipped, 2 todo. Examples completed. |
| Alignment tests                 | 13 passed, 4 expected fail.                                                        |
| Policy file paths               | 27 resolve.                                                                        |
| Approval ledger                 | 57 approvals. Chain intact and every signature checks out.                         |
| Governance tests (approval log) | 24 passed.                                                                         |

**Checks not run**

- Alignment fixture re-capture (GOV-4): needs a server running this code with the owner's key.
- Live export from this environment: no reader credential here.

**Phase status change:** none.

**Open items**

1. GOV-4: Alignment fixture re-capture (owner).
2. Reader password rotation after it was pasted in chat (owner).
3. GOV-8: untracked files on the owner's checkout.
4. A failing trip hook is logged and does not undo the trip. Open reviews may stay open after a hook failure. This is a known limit recorded in PR #996.
5. PR #996 needs one approval from someone other than the author.
6. Re-run the kill-switch integration files against `0450ba41` to close the gap noted above.

**Phase status change:** none.

### 2026-12-17: documentation update for the session changes

- **Commands:** pre-push preflight at `71079fb9`, run by the pre-push hook; typecheck; the architecture suite was not re-run for this commit.
- **Runtime:** Node v24.22.2, Linux. Durations were not recorded. Local PostgreSQL 16 on port 55432.
- **Commit tested:** `71079fb9` (`docs: record the kill switch, Node version and review changes`).
- **Branch:** `claude/document-session-changes`
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                      | Value                                                                                                           |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Pre-push preflight at `71079fb9` | Test files: 568 passed, 1 skipped (569). Tests: 5325 passed, 2 expected fail, 1 skipped, 2 todo (5330). Passed. |
| Typecheck at `71079fb9`          | Passed, as part of the pre-push run.                                                                            |

**Checks not run**

- Mutation testing (Stryker): not run.
- Production server boot: not run.
- Live connector calls: not run.
- Assurance-plan runs: not run. This is a documentation change.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. The documentation update record is `testing/documentation-update-2026-12-17-session-changes.md`. It follows `testing/templates/documentation-update.md`.
2. PR for `claude/document-session-changes` has not been opened. Open one only if asked.

**Phase status change:** none.

### 2026-12-18: production migrations applied through the production workflow

- **Command:** Production migrations workflow (`.github/workflows/migrations-production.yml`), run `50315424834`, triggered by the push that merged PR #998. Plan job: preflight, `pg_dump` backup, `pg_restore --list` check, artifact upload. Apply job, after the owner's approval: `npx --yes supabase@3.1.0 db push --remote="$SUPABASE_DB_URL" --yes`.
- **Runtime:** GitHub Actions. Plan job 14:35:54 to 14:37:49 UTC. Apply job 14:38:34 to 14:38:53 UTC. Supabase CLI 3.1.0. Post-apply SQL checks run by the owner in the Supabase SQL editor for `parmana-production-db`.
- **Commit tested:** `5bc8c3a` (`main`, the merge of PR #998, whose head was `f1f49fb`).
- **Branch:** `main` for the workflow run. This entry is on `claude/document-production-migration`.

**Results**

| Measurement                                                | Value                                                                                                                                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Plan job                                                   | Success. Backup verified: 940 entries in the table of contents. Artifact `production-backup-50315424834` uploaded.                                                                         |
| Apply job                                                  | Success. Applied 7 migrations, in order: `20261206120000_execution_outcome_connector.sql` through `20261212120000_rename_inbound_payment_refund_columns.sql`. `Finished supabase db push.` |
| Post-apply check: migration tracking and approval sequence | `migrations_table_exists` true; `approval_table_exists` true; `approval_sequence_exists` true.                                                                                             |
| Post-apply check: inbound column rename                    | `decisions_subject_id` true; `decisions_no_payment_id` true; `outcomes_subject_id` true; `outcomes_completion_id` true; `outcomes_no_old_columns` true; `no_refunded_status` true.         |

**Checks not run**

- The plan job's "Would push these migrations" list was not compared line by line with the apply log in this entry. The apply log shows the 7 migrations above.
- The artifact's retention period was not read. The artifact is a full production dump and has not been deleted.
- The Docker `self-hosted` check on `f1f49fb` was not confirmed in this entry.

**Open items**

1. Owner: check the retention of artifact `production-backup-50315424834` and delete it once the migration is accepted.
2. GOV-4: Alignment fixture re-capture (owner).
3. Owner: confirm the `self-hosted` check on `main` after PR #998, and run the Docker quickstart once.

### 2026-12-19: D40 offline checks for a whole record, step-up and source answers

- **Commands:**
  - `npx tsx scripts/generate-d40-vectors.ts /root/scratch-d40-vectors/out2` (core, outside the repository)
  - `node` checks against `parmana-verifier/src` (`verifyBusinessConditions`, `verifyPolicyChangeApproval`, `verifyExecutionTrustRecord`), run from `/root/scratch-d40-check/` with tampered copies
  - `npm test` in `parmana-verifier` (Node)
  - `python3 -m pytest -q` in `parmana-verifier/python` (Python)
  - `npx prettier --check` on the changed docs and `scripts/generate-d40-vectors.ts`
- **Runtime:** Node v24.23.0 (verifier), Linux. Durations not recorded, except Node suite 860 ms and Python suite 2.71 s.
- **Commit tested:** core `81cb0cba` (generator); verifier `ae05963`.
- **Branch:** `ccr-56be3a77-ya84iu` (both repositories)
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                                                                 | Value                                                                                 |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Source answer (core-produced) through `verifyBusinessConditions`            | valid; 1 checked; no errors                                                           |
| Policy change approval (core-produced) through `verifyPolicyChangeApproval` | valid; recordSignature and stepUpAuthorization true; nonce reported as not checked    |
| Tampered source answer value                                                | refused (valid: false)                                                                |
| Tampered policy change `policyVersion`                                      | refused (valid: false)                                                                |
| Whole execution trust record with source answer (script-built)              | valid; trustRecordHash, signatures, authorization, sourceAnswers true; approvals null |
| Tampered source answer in that record                                       | refused (valid: false)                                                                |
| Tampered transaction amount in that record                                  | refused (valid: false)                                                                |
| Verifier Node suite (`npm test`)                                            | 210 tests, 210 pass, 0 fail                                                           |
| Verifier Python suite (`pytest`)                                            | 186 passed                                                                            |
| Prettier on changed files                                                   | passed (see the documentation update record)                                          |

**Checks not run**

- Runtime-produced execution authorization and record through the offline verifier: not run. The record above was assembled by the generator script, and its authorization payload has only `version`, `authorizedAt` and `businessConditions`.
- Step-up nonce across records: not checked by design; the verifier reports it as not checked.
- Core `approvers` enforcement for checker keys: not implemented in core.
- Core full vitest suite at `81cb0cba`: not run in this entry. The last full core unit and Postgres runs are recorded in the D40 work and the 19 December changelog.
- Mutation testing: not run.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. Verify a runtime-produced record offline, once the generator uses the runtime path.
2. Decide whether the step-up nonce should be checked across records, and how.
3. Decide whether core should enforce that checker keys appear in the trust file's `approvers` section.
4. PR #999 is unchanged; no pull request has been opened for this work.

**Phase status change:** none.

### 2026-12-19: D40 runtime-produced record verified offline

- **Commands:**
  - `npm run build:packages` (exit 0), needed because tests import `dist/`
  - `npx vitest run packages/runtime/tests/unit/zz-d40-runtime-vector.tmp.test.ts` (a temporary test that runs `RuntimeEngine` and writes the record; removed from the repository afterwards, copy kept outside)
  - `node runtime-check.mjs` in `/root/scratch-d40-check/` (verifier `parseTrustPolicy`, `verifyExecutionTrustRecord`, with tampered copies)
- **Runtime:** Node v24.23.0, Linux. Vitest run 776 ms to 833 ms.
- **Commit tested:** core `505eb9dc` (working tree clean at that commit, apart from the temporary test); verifier `ae05963`.
- **Branch:** `ccr-56be3a77-ya84iu` (both repositories)
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                                         | Value                                                                                |
| --------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Build                                               | exit 0                                                                               |
| Temporary runtime test                              | 1 passed. Decision `AUTHORIZED`. Business condition carries `sourceAnswer`.          |
| Runtime record through `verifyExecutionTrustRecord` | valid; trustRecordHash, signatures, authorization, approvals, sourceAnswers all true |
| Tampered source answer value                        | refused (valid: false)                                                               |
| Tampered transaction amount                         | refused (valid: false)                                                               |

**Checks not run**

- Production keys and the HTTP business source: not run. The test used a generated source key and the test-support approver.
- Version 2 authorization from the runtime: not run. The runtime emitted version 1, the default.
- Core full vitest suite at `505eb9dc`: not run in this entry.
- Mutation testing: not run.

**Defect found, not fixed**

- `packages/runtime/src/business-validation/TrustedSignalResolver.ts` copies `sourceAnswer` into the integrity proof only inside the branch that also copies `sourceProof`. A source giving `sourceAnswer` without `sourceProof` loses the answer silently. The HTTP source always gives both, so production is not affected today. The fix is small, but it needs an owner decision on whether it ships now.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. Decide whether to fix the resolver so `sourceAnswer` is kept regardless of `sourceProof`, with a test.
2. Run the runtime check through the HTTP source and production key configuration.
3. Run a version 2 authorization through the same check.
4. Decide how the step-up nonce is checked across records.
5. Decide whether core enforces checker-key membership in `approvers`.

**Phase status change:** none.

### 2026-12-19: resolver keeps a source's signed answer without sourceProof

- **Commands:**
  - `npx vitest run packages/runtime/tests/unit/trusted-signal-resolver.test.ts` (with and without the change, to show the new test covers the defect)
  - `npm run build:packages` (exit 0)
  - `npx vitest run packages/runtime packages/api/tests/unit/http-business-signal-source.test.ts packages/api/tests/unit/policyV2SourceEndToEnd.test.ts`
  - `npm run typecheck` (exit 0)
  - `npx prettier --check` on the changed files
- **Runtime:** Node v24.23.0, Linux. Durations not recorded.
- **Commit tested:** the working tree on `fb85261e` plus this fix; the fix is committed with the documentation update that follows.
- **Branch:** `ccr-56be3a77-ya84iu`
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                       | Value                                     |
| --------------------------------- | ----------------------------------------- |
| Resolver tests with the change    | 22 of 22 pass                             |
| Resolver tests without the change | new test fails (1 failed, 21 passed)      |
| Runtime and HTTP source suites    | 51 files passed; 395 tests passed, 2 todo |
| Typecheck                         | exit 0                                    |
| Prettier on changed files         | passed                                    |

**Checks not run**

- Core full vitest suite: not run in this entry.
- Production keys and the HTTP source through the runtime check: not run.
- Mutation testing: not run.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. Re-run the runtime record check (`505eb9dc`-era temporary test) with a source giving `sourceAnswer` alone, to confirm the record now carries it without `sourceProof`. Not run in this entry.
2. Run the runtime check through the HTTP source and production keys.
3. Run a version 2 authorization through the check.
4. Decide the cross-record step-up nonce check.
5. Decide whether core enforces checker-key membership in `approvers`.

**Phase status change:** none.

### 2026-12-19: runtime record check with a sourceAnswer-only source

- **Commands:**
  - Temporary test `packages/runtime/tests/unit/zz-sa-only.tmp.test.ts` (copy of the earlier runtime export test with `sourceProof` and `sourceProofVerified` removed). Run with `D40_RUNTIME_OUT=/root/scratch-d40-runtime/out-sa npx vitest run packages/runtime/tests/unit/zz-sa-only.tmp.test.ts`. Removed from the repository afterwards.
  - `node runtime-check-sa.mjs` in `/root/scratch-d40-check/` (verifier `parseTrustPolicy` and `verifyExecutionTrustRecord`, with tampered copies).
- **Runtime:** Node v24.23.0, Linux. Durations not recorded.
- **Commit tested:** core `5f113efd` (resolver fix in place; working tree clean at that commit); verifier `ae05963`.
- **Branch:** `ccr-56be3a77-ya84iu` (both repositories)
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                                                            | Value                                                                                |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Temporary runtime test (source gives `sourceAnswer`, no `sourceProof`) | 1 passed. Decision `AUTHORIZED`.                                                     |
| Business condition in the runtime record                               | carries `sourceAnswer`, with 1 signature                                             |
| Runtime record through `verifyExecutionTrustRecord`                    | valid; trustRecordHash, signatures, authorization, approvals, sourceAnswers all true |
| Tampered source answer value                                           | refused (valid: false)                                                               |
| Tampered transaction amount                                            | refused (valid: false)                                                               |

**Checks not run**

- Production keys and the HTTP business source through the runtime check: not run.
- Version 2 runtime authorization: not run. The runtime emitted version 1, the default.
- Core full vitest suite at `5f113efd`: not run in this entry.
- Mutation testing: not run.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. Run the runtime check through the HTTP business source and production keys.
2. Run a version 2 authorization through the check.
3. Decide how the step-up nonce is checked across records.
4. Decide whether core enforces checker-key membership in `approvers`.

**Phase status change:** none.

### 2026-12-30: full preflight on the inherited-key and test-mode gate follow-up

- **Commands:** `npm run preflight` (run by the pre-push hook on `git push`). It runs `npm run check` (typecheck, lint, format:check, check:python-models, check:policy-paths, test, build) and `npm run examples`.
- **Runtime:** Node v24, Linux (sandbox). Durations not recorded.
- **Commit tested:** core `2fdd83bd5a3d0336188a20d3480fe94d02f1897c`
- **Branch:** `claude/followup-hasown-test-gate` (PR #1132, not merged)
- **Run by:** session (Claude Code), at the owner's direction

**Results**

| Measurement                   | Value                                                                                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Test files                    | 618 passed (618)                                                                                                                                             |
| Tests                         | 5732 passed, 6 expected fail, 6 todo (5744 total)                                                                                                            |
| Examples (`npm run examples`) | ran as part of preflight; exit 0                                                                                                                             |
| Regression tests added        | inherited keyIds (`constructor`, `__proto__`, `toString`) return false; the schema gate is built for Postgres under NODE_ENV=test and not for memory storage |

**Checks not run**

- Mutation testing: not run.
- Docker quickstart and the `self-hosted` CI job on this exact commit: not run here. The Docker daemon is not available in this sandbox. CI reports them on the PR.
- Production readiness and live executor vendor tests: not run.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. Review and merge #1132. The owner has not yet reviewed it.
2. Confirm CI on #1132 passes.

**Phase status change:** none.

### 2026-12-30: core full vitest suite

- **Command:** `npm ci`, then `npm test` (runs `pretest` and `build:packages`, then `vitest run`).
- **Runtime:** Node v24.24.0, npm 10.9.9, Linux. Wall time about 2 minutes 7 seconds. Vitest reported a duration of 124.43 s.
- **Commit tested:** `e448073585dd692ae87f7ec4b9fa8dc5e1fefee6`. Working tree clean before the run.
- **Branch:** `claude/nice-cerf-d234kg`
- **Run by:** session (Claude Code), at the owner's direction

A first attempt on the same commit did not run any tests. It passed the build steps and then failed because `--trace off` was passed to vitest, which does not accept it. It was rerun without that flag. That first attempt is not a result.

**Results**

| Measurement             | Value                                                                  |
| ----------------------- | ---------------------------------------------------------------------- |
| Test files              | 570 passed, 48 skipped (618 total)                                     |
| Tests                   | 5542 passed, 185 skipped, 6 todo (5739 total)                          |
| Expected failures       | 6 (reported by vitest as "expected fail")                              |
| Exit code of `npm test` | 0                                                                      |
| Build steps (`pretest`) | passed: TypeScript build, dist stamps, SDK build, dist freshness check |

**Checks not run**

- Verifier repository tests: not run in this entry.
- Readiness gate CI checks (G3, G7, G8 need GitHub data): not run in this entry.
- Mutation testing: not run.
- Production keys and the HTTP business source through the runtime check: not run.
- Lint, format and typecheck (part of `npm run check`, not `npm test`): not run in this entry.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. 48 test files and 185 tests were skipped. The reasons were not recorded in this entry. Classify them, or record why each is skipped.
2. 6 expected-failure and 6 todo tests need an owner decision on whether they stay as known gaps.
3. Run the verifier repository's test suite at its pinned commit.
4. `npm ci` reported 1 moderate severity vulnerability. Not reviewed in this entry.

**Phase status change:** none.

### 2027-01-02: FSAT Stage A journey, tests 01 to 15 on the runtime path

- **Command:** owner's run: `node scripts/fsat/full-check.mjs` with `FSAT_LEVELS=journey`, `FSAT_DATABASE_URL` (a disposable Postgres database, entered at a secure prompt), `FSAT_EXECUTOR_DIR` and `FSAT_VERIFIER_DIR` set to the owner's checkouts. Sandbox run: the same script with the database URL unset, so test 12 is BLOCKED.
- **Runtime:** owner's machine: Windows, Node v24.18.0 (from the owner's error output). Sandbox: Linux, Node v24.24.0.
- **Commit tested:** core `c53fd207` (owner's run, branch `claude/fsat-executor-restart`). Executor `6aa00dd` on `main`, rebuilt with `npm ci` and `npm run build` before the run. Sandbox run: core `94480609`, executor `6aa00dd` (a clean worktree, built).
- **Branch:** `claude/fsat-executor-restart`. Pull request #1188, not merged.
- **Run by:** owner (Windows run); session (sandbox run).

**Results**

| Measurement                          | Owner, Windows, rebuilt executor |     Sandbox, no database |
| ------------------------------------ | -------------------------------: | -----------------------: |
| Journey tests PASS (of 15)           |                               15 |                       14 |
| Journey tests BLOCKED                |                                0 | 1 (test 12, no database) |
| Journey tests FAIL                   |                                0 |                        0 |
| Counts line (includes `journey.run`) |                          PASS 16 |       PASS 15, BLOCKED 1 |

Test 13 on the owner's machine first failed with `200 success false` from a stale executor `dist` built before the D45 fix. After `npm run build`, it answered `502 EXECUTION_OUTCOME_UNKNOWN`. That first failure is recorded as a fact about the stale build, not as a result for the source.

**Checks not run**

- Test 12 in the sandbox and in CI: no disposable database in the sandbox or in CI. It ran on the owner's machine only.
- Test 13 at the runtime level: the journey checks the executor's answer, not how core records the unknown outcome.
- The verifier checkout's commit on the owner's machine was not recorded. Tests 14 and 15 need the verifier's `main` (its `--unsigned-trust` option).
- The merge of `main` into the branch (`693b83ad`) was not re-run. It kept the branch's versions of the three harness files and took `main`'s other changes.
- Stage B and later stages: not started.
- Repository CI on pull request #1188: not run. The pull request is blocked until its checks and review are complete.
- Live Razorpay and live money: not used. Both runs used a fake provider.

**Survivor classification:** not applicable. No mutation run.

**Open items**

1. Test 12 needs a place where the disposable-database run happens regularly. Owner decision.
2. The journey runs the compiled executor. A pull without `npm run build` runs stale code. Recorded in the FSAT plan and in `docs/assurance/OPEN_ITEMS.md`.
3. Pull request #1188 includes the test 07 commits from pull request #1186, which is still open. Merge order is an owner decision.
4. The FSAT tests 07, 10 and 11 use an in-memory grant registry and a recording connector. They do not prove a maker-checker store or a database unique constraint.

**Phase status change:** none. FSAT is tracked in `docs/product/FSAT-PLAN.md`, not as an assurance phase. Passing all 15 journey tests does not validate the system. The FSAT plan's own rule keeps the whole-system result at "not validated" until the owner accepts the evidence.

### 2027-01-02: dated note correcting the FSAT entry of 2027-01-02

- **Correction:** the entry above says "Pull request #1188, not merged". Pull request #1188 was merged into `main` on 2 January 2027 as a squash merge (`1577b915`). The entry was written before that merge and is not changed otherwise.
- **Pull request #1186:** closed as superseded by #1188 on 2 January 2027. Its one commit (`92510bb9`) has no content that is not in `main`. The conflicts it showed were with older versions of the same files.
- **Documentation commit:** the entry above was committed after #1188 had merged into its branch history, so it did not reach `main` with #1188. It reaches `main` through this pull request.
- **Phase status change:** none.

### 2027-01-02: FSAT journey run on the owner's Windows machine, after pulling, with a rebuilt executor

- **Command:** `node scripts/fsat/full-check.mjs` with `FSAT_LEVELS=journey`, `FSAT_DATABASE_URL` (a disposable Postgres database, entered at a secure prompt), `FSAT_EXECUTOR_DIR` and `FSAT_VERIFIER_DIR` set to the owner's checkouts. Before the second run, the executor was built with `npm ci` and `npm run build`.
- **Runtime:** Windows, Node v24.18.0 (from the owner's output).
- **Commit tested:** core `ecb4f2af` on `claude/fsat-executor-restart` (the owner's checkout branch). Executor `6aa00dd` on `main`, rebuilt before the second run.
- **Branch:** `claude/fsat-executor-restart`. This checkout does not include PR #1190 (guard tests) or PR #1191 (build freshness check), which are on `main`.
- **Run by:** owner.

**Results**

| Run                                               | Counts                                   | Notes                                                                                                                                                          |
| ------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First run, before the executor was rebuilt        | PASS 15, FAIL 1 (journey.13)             | Test 13 answered 200 with `success false`, the stale-build answer. The journey did not stop: the build-freshness check passed, which the check did not expect. |
| Second run, after `npm run build` in the executor | PASS 16 (all 15 tests and `journey.run`) | Test 13 answered 502 `EXECUTION_OUTCOME_UNKNOWN`.                                                                                                              |

**Checks not run**

- The build-freshness check (PR #1191) and the guard tests (PR #1190) were not on the owner's checkout. Those runs did not exercise them.
- The reason the first run's build passed the freshness check is not known. The check compares file times only, so it cannot show that `dist` was built from the checked-out source.
- Test 12 passed on the owner's machine with the database. It was not run in CI.

**Open items**

1. The owner's checkout is on `claude/fsat-executor-restart`. Pull `main` (or check out `main`) to get the guard tests and the build-freshness check. See FSAT-9 in `docs/assurance/OPEN_ITEMS.md`.
2. The freshness check did not stop the first run. Stamping each build with the commit it was built from, and comparing it with `HEAD`, would close the gap. See FSAT-2 (dated note) in `docs/assurance/OPEN_ITEMS.md`.

**Phase status change:** none.

### 2027-01-02: dated note on how the executor's refusal is recorded (FSAT-3)

- **Change:** PR #1194 (merged as `10c08242`) records the executor's 403 "release refused" answer as a refusal with its reasons, not as an unknown outcome. Other failures stay unknown. Owner decision recorded in `docs/assurance/OPEN_ITEMS.md` (FSAT-3).
- **Command run on the branch before merge:** `node scripts/fsat/full-check.mjs` with `FSAT_LEVELS=journey`, `FSAT_EXECUTOR_DIR` on a worktree of executor `main` (`6aa00dd`), no `FSAT_DATABASE_URL`. Runtime: Linux sandbox, Node from the sandbox image.
- **Results:** PASS 16, BLOCKED 1 (test 12, no database in the sandbox). Test 13 answered 502 `EXECUTION_OUTCOME_UNKNOWN`. Refusals read "Not released ... Nothing was executed".
- **Checks not run:** test 12 in this sandbox (needs a disposable database); the owner's machine after pulling `main` (pending).
- **Not a validation:** this run is a sandbox run and does not change the whole-system status, which stays "not validated" until the owner accepts the FSAT evidence.
- **Phase status change:** none.
