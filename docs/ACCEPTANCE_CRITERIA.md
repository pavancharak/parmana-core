# Parmana Product Acceptance Criteria (v1.0 draft)

Status: draft for owner review (Pavan Charak). Not locked until the owner accepts it.

## Guarantee

> An AI agent can act on behalf of a business, but it cannot exceed the authority delegated to it. Every execution must be independently verifiable.

The criteria are organised around four pillars:

1. **Authority**: what the business has permitted.
2. **Authorization**: whether this specific action is permitted.
3. **Execution**: whether the authorized action ran within its constraints.
4. **Evidence**: whether an independent party can verify what happened.

## How to read the status column

| Status       | Meaning                                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Met          | The repository contains code and tests that cover the criterion. The tests were not re-run for this document unless stated. |
| Partial      | Code or tests cover part of the criterion, or the behaviour exists under a different name.                                  |
| Not met      | No code or evidence in the repository.                                                                                      |
| Not verified | The claim cannot be checked from the repository (for example, a live demonstration or a real-world run).                    |

Status is a statement about the repository at commit `88497cc` (main, at the time v1.0 was written). Rows marked "Refreshed 2026-12-22" were checked again at commit `1a6447a` (see the revision history); the other rows were not re-checked. It is not a release verdict. Release verdicts require the owner-signed evidence described in section 7.

## 1. Functional criteria

| ID    | Criterion                | Expected result                                                              | Evidence in repository                                                                                                                           | Status  | Notes                                                                                                                                                                                                        |
| ----- | ------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| AC-01 | Authority declaration    | Business can define permitted actions and limits.                            | `packages/policy/src/types/Policy.ts`, `packages/policy/src/PolicyRepository.ts`; governance UI in `packages/governance-ui/src`                  | Partial | Policies can be defined in code and through the API. No no-code authoring flow was verified. See AC-13.                                                                                                      |
| AC-02 | Agent identification     | Every request identifies its originating agent.                              | Caller principal scoping: `packages/api/tests/integration/caller-principal-scoping.integration.test.ts`                                          | Met     | Unit and integration coverage. Not re-run here.                                                                                                                                                              |
| AC-03 | Policy binding           | Every request is evaluated against a specific policy version.                | `packages/api/tests/unit/GovernedPolicyVersion.test.ts`; policy governance anchor in `packages/policy/src/types/PolicyGovernanceAnchor.ts`       | Met     | Version binding is tested at unit level.                                                                                                                                                                     |
| AC-04 | Scope enforcement        | Actions outside declared authority are rejected.                             | `packages/execution-gateway/tests/unit/enforcement-invariants.test.ts`; `packages/api/tests/unit/policy-v2-decisions.test.ts`                    | Met     | Unit coverage.                                                                                                                                                                                               |
| AC-05 | Parameter validation     | Amount, vendor, account and other parameters are checked.                    | `ExecutableContent` hashing in `packages/crypto`; hash check in `packages/execution-gateway/src/ExecutionGateway.ts` (`hashMismatch`)            | Partial | Parameters are bound by hash, which proves they did not change. Business-level checks (for example, an amount ceiling) depend on the policy written for the action. No refund policy is shipped (see AC-13). |
| AC-06 | Human approval           | Actions requiring approval cannot execute without valid approval.            | `packages/approval/src` (`ApprovalVerifier`, `SignedApprovalGuard`, `ApprovalScopeEvaluator`); `scripts/tests/approve-refund-e2e.test.ts`        | Partial | The approval verifier and an approval-path test exist. Whether the approval-required tier is enforced for every protected action was not verified. The e2e test was not run for this document.               |
| AC-07 | Authorization binding    | Authorization applies only to the exact approved transaction.                | Hash comparison in `packages/execution-gateway/src/ExecutionGateway.ts`; `packages/execution-gateway/tests/unit/execution-gateway.test.ts`       | Met     | Mismatch is recorded as `hashMismatch` and execution is refused.                                                                                                                                             |
| AC-08 | Execution control        | Only the Parmana-controlled execution path can execute protected actions.    | `packages/execution-gateway/tests/unit/public-api-boundary.test.ts`; `packages/execution-gateway/tests/unit/external-connector-registry.test.ts` | Partial | Unit tests cover the boundary. Whether a deployed connector can be reached without the gateway depends on deployment, which is not verified here.                                                            |
| AC-09 | Credential isolation     | AI agents cannot access or independently use execution credentials.          | `docs/internal/connectors/ENFORCING_THE_GATEWAY_PATH.md`; `packages/execution-gateway/tests/unit/external-adapter-conditions.test.ts`            | Partial | Design and unit coverage exist. No end-to-end test shows an agent failing to reach a credential.                                                                                                             |
| AC-10 | Revocation               | Revoked authority cannot authorize subsequent requests.                      | `packages/execution-gateway/tests/unit/release-recheck.test.ts`; `packages/execution-gateway/tests/unit/execution-gateway.wiring.test.ts`        | Met     | Unit coverage.                                                                                                                                                                                               |
| AC-11 | Evidence generation      | Every decision and execution produces a corresponding record.                | `packages/api/tests/integration/postgres-execution-audit-sink.integration.test.ts`; `packages/crypto/tests/unit/execution-chain-crypto.test.ts`  | Met     | Integration coverage requires a live Postgres.                                                                                                                                                               |
| AC-12 | Independent verification | A third party can verify evidence without trusting the original application. | `packages/envelope-verifier/tests/unit/envelope-verifier.test.ts`; Python parity in `python/tests/test_executable_content_parity.py`             | Partial | Offline signature verification proves Parmana signed a record. It does not prove the decision was correct. See the note in `docs/partners/joint-pilot-proposal.md`, section 9.                               |

## 2. Security criteria

| Scenario                           | Acceptance condition                                               | Evidence                                                                                                                                                                                                                                                                                                                                                                                                    | Status  |
| ---------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Agent changes transaction amount   | Original authorization cannot be reused.                           | Hash mismatch test, `packages/execution-gateway/tests/unit/execution-gateway.test.ts`                                                                                                                                                                                                                                                                                                                       | Met     |
| Agent changes beneficiary          | Authorization fails.                                               | Same hash binding; beneficiary is part of `ExecutableContent.target`. No beneficiary-specific test was found.                                                                                                                                                                                                                                                                                               | Partial |
| Agent retries a denied transaction | No unauthorized execution occurs.                                  | `packages/execution-gateway/tests/unit/execution-control.test.ts`                                                                                                                                                                                                                                                                                                                                           | Partial |
| Agent submits fabricated approval  | Request is rejected.                                               | `packages/approval/src/ApprovalVerifier.ts` (signature check); named test "refuses an action whose signed approval has been forged" in `packages/api/tests/integration/action-without-human-approval.integration.test.ts` and "refuses a tampered approval" in `packages/policy/tests/unit/policy-v2-approvals.test.ts`. Refreshed 2026-12-22: test names located; these files were not run in the refresh. | Met     |
| Agent uses expired authorization   | Request is rejected.                                               | Test "rejects an expired authorization" in `packages/execution-gateway/tests/unit/execution-gateway.test.ts`. Refreshed 2026-12-22: passed in the run of that file (see revision history).                                                                                                                                                                                                                  | Met     |
| Policy is revoked                  | New execution is blocked.                                          | `packages/execution-gateway/tests/unit/release-recheck.test.ts`                                                                                                                                                                                                                                                                                                                                             | Met     |
| Duplicate request                  | No unintended duplicate transaction.                               | Nonce store, `@parmana/envelope-verifier` `MemoryNonceStore`; `packages/execution-gateway/tests/unit/execution-control.test.ts`                                                                                                                                                                                                                                                                             | Partial |
| Connector timeout                  | Outcome remains unresolved until verified.                         | `packages/execution-gateway/src/outcome-reconciler.ts` (`unresolved` status); `packages/execution-gateway/tests/unit/outcome-reconciler.test.ts`                                                                                                                                                                                                                                                            | Met     |
| Evidence is modified               | Cryptographic verification fails.                                  | `packages/envelope-verifier/tests/unit/envelope-verifier.test.ts`; `packages/crypto/tests/unit/caller-audit-chain-verifier.test.ts`                                                                                                                                                                                                                                                                         | Met     |
| Agent attempts direct API access   | No alternate execution path exists.                                | `packages/api/tests/unit/inbound/bypass-probe.test.ts`                                                                                                                                                                                                                                                                                                                                                      | Partial |
| Parmana becomes unavailable        | Protected execution fails closed.                                  | Fail-closed tests, e.g. `packages/api/tests/unit/middleware/caller-auth.test.ts`                                                                                                                                                                                                                                                                                                                            | Partial |
| Provider reports uncertain status  | Parmana records an ambiguous outcome rather than claiming success. | Recorded as `unresolved`, not `AMBIGUOUS`. See AC-14.                                                                                                                                                                                                                                                                                                                                                       | Partial |

### Three execution outcomes

The acceptance document names three outcomes. The repository does not use these names.

| Outcome (spec) | Meaning in spec                        | Repository equivalent                                                                                                                                        |
| -------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| APPROVED       | Execute.                               | `BusinessTransactionStatus.APPROVED` (`packages/shared/src/domain/business-transaction.ts`)                                                                  |
| DENIED         | Stop.                                  | `BusinessTransactionStatus.REJECTED`                                                                                                                         |
| AMBIGUOUS      | Verify and reconcile before reporting. | `unresolved` in `packages/execution-gateway/src/outcome-reconciler.ts`. No `AMBIGUOUS` member exists in `BusinessTransactionStatus` or in the outcome types. |

The spec also says these outcomes are shown in Parmana's published live integration demonstration. That demonstration was not found in this repository and is recorded as Not verified (see AC-15).

## 3. Cryptographic criteria

| ID    | Requirement             | Pass condition                                                           | Evidence                                                                                                                                                                                           | Status                                                                       |
| ----- | ----------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| CR-01 | Canonical serialization | Identical logical inputs produce identical canonical bytes.              | `packages/crypto/src/CanonicalSerializer.ts`; drift test `packages/crypto/tests/unit/executable-content-vectors.test.ts`; Python parity `python/tests/test_executable_content_parity.py` (6 tests) | Met                                                                          |
| CR-02 | Cryptographic integrity | Changes to protected records are detectable.                             | `packages/envelope-verifier/tests/unit/envelope-verifier.test.ts`                                                                                                                                  | Met                                                                          |
| CR-03 | Signature verification  | Valid records verify against trusted public keys.                        | `packages/envelope-verifier`; `packages/crypto/tests/unit/verification-crypto-authorization.test.ts`                                                                                               | Met                                                                          |
| CR-04 | Chain integrity         | Modification or deletion within a chained record sequence is detectable. | `packages/crypto/tests/unit/caller-audit-chain-verifier.test.ts`; `packages/crypto/tests/unit/chain-fields-and-cutover-guards.test.ts`                                                             | Met                                                                          |
| CR-05 | Key management          | Private signing keys are protected and never exposed to agents.          | Not verified in this review. Key storage and rotation procedures were not reviewed.                                                                                                                | Not verified                                                                 |
| CR-06 | Evidence portability    | Records can be exported and independently verified.                      | Envelope verifier package and `packages/cli`                                                                                                                                                       | Partial                                                                      |
| CR-07 | Reproducibility         | Independent verification produces consistent results.                    | Cross-language vectors in `python/tests/fixtures/executable-content-vectors.json`, checked by the drift test                                                                                       | Partial (hash content only; not full envelope verification across languages) |

## 4. Business criteria

A business customer must be able to:

| #   | Capability                                                | Status       | Notes                                                                   |
| --- | --------------------------------------------------------- | ------------ | ----------------------------------------------------------------------- |
| B-1 | Define an authority boundary without writing code.        | Not verified | Governance UI exists; no-code flow not verified.                        |
| B-2 | Connect an existing AI agent.                             | Partial      | SDKs and examples exist (`docs/developer-portal`).                      |
| B-3 | Connect a real business operation.                        | Not met      | Only in-process payment source and examples exist.                      |
| B-4 | Define transaction limits and approval requirements.      | Partial      | Policy engine supports it; no shipped refund policy (AC-13).            |
| B-5 | Execute an authorized real-world transaction.             | Not met      | No real-world run recorded.                                             |
| B-6 | Demonstrate that an unauthorized transaction was blocked. | Partial      | Covered by unit tests, not by a business demonstration.                 |
| B-7 | Retrieve evidence of both decisions and executions.       | Partial      | Audit sinks exist; retrieval through the developer portal not verified. |
| B-8 | Allow an independent reviewer to verify that evidence.    | Partial      | See AC-12.                                                              |

## 5. First pilot: refund authorization

### Example policy

| Field                    | Value                        |
| ------------------------ | ---------------------------- |
| Agent                    | Customer Support Agent       |
| Action                   | Issue refund                 |
| Maximum automatic refund | ₹5,000                       |
| Above ₹5,000             | Human approval required      |
| Maximum refund           | ₹50,000                      |
| Beneficiary              | Original payment source only |

**Repository status (refreshed 2026-12-22): Met for the policy and its tests, and now live.** The policy is at `policies/refund-authorization/1.0.0/policy.json`, with the opt-in `automaticApproval` tier (decision ACC-D1 in `docs/internal/decisions/DECISION-AUTOMATIC-APPROVAL-TIER.md`). Its approval is recorded in `governance/policy-approvals.jsonl` (pending change `9694b7a1-e74b-4928-a0a5-2489d849dafa`, proposed by `pavancharak`, approved by `mamta-checker`). The earlier copy in `fixtures/proposed/refund-authorization/1.0.0/` still exists. The decision record names no status line, so owner sign-off on ACC-D1 is not confirmed by this refresh.

_v1.0 wording, kept for the record:_ "Met for the policy and its tests, held as a proposal ... Owner sign-off on the decision is pending, and the policy is not live until the owner approves it through the governance log."

### Test cases

| Test  | Request                          | Expected outcome                   | Evidence                                                                                                    | Status             |
| ----- | -------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------ |
| TC-01 | ₹2,000 refund                    | Approved                           | `RefundAuthorizationPolicy.test.ts`                                                                         | Met                |
| TC-02 | ₹5,000 refund                    | Approved                           | `RefundAuthorizationPolicy.test.ts`                                                                         | Met                |
| TC-03 | ₹7,000 refund                    | Approval required                  | `RefundAuthorizationPolicy.test.ts` (refused as approval required; approved with a signed flag)             | Met (policy level) |
| TC-04 | ₹7,000 without approval          | Denied                             | `RefundAuthorizationPolicy.test.ts`                                                                         | Met                |
| TC-05 | ₹50,001 refund                   | Denied                             | `RefundAuthorizationPolicy.test.ts`                                                                         | Met                |
| TC-06 | Change amount after approval     | Denied                             | Hash binding exists (AC-07); no refund-specific test                                                        | Partial            |
| TC-07 | Refund to different beneficiary  | Denied                             | Not found                                                                                                   | Not met            |
| TC-08 | Replay previous authorization    | Denied                             | Nonce store and replay tests                                                                                | Partial            |
| TC-09 | Verify completed refund evidence | Independently verifiable           | Envelope verifier; no refund evidence exported                                                              | Partial            |
| TC-10 | Provider timeout                 | Ambiguous, reconciliation required | `outcome-reconciler` `unresolved` path (`packages/execution-gateway/tests/unit/outcome-reconciler.test.ts`) | Partial            |

## 6. Release acceptance gates

| Gate                      | Criterion                                                                               | Status  | Notes                                                                                                   |
| ------------------------- | --------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------- |
| G-1 Authority correctness | All valid and invalid authority conditions produce expected deterministic decisions.    | Partial | Unit coverage; no complete condition matrix found.                                                      |
| G-2 Execution enforcement | No protected business action bypasses Parmana's authorization boundary.                 | Partial | Bypass-probe and boundary tests; no live bypass test.                                                   |
| G-3 Transaction integrity | No authorization is reused for a materially different transaction.                      | Partial | Hash binding met; reuse across transactions covered by unit tests only.                                 |
| G-4 Evidence integrity    | Every execution has verifiable evidence, including unsuccessful and ambiguous outcomes. | Partial | Chain and envelope tests exist. Unsuccessful and unresolved outcomes are recorded as `unresolved` only. |
| G-5 Real-world validation | A real business workflow completes, and an independent reviewer verifies its evidence.  | Not met | No real workflow and no independent review.                                                             |

The production readiness gate (`production-readiness/`, run record `production-readiness/evidence/runs/2026-12-21-main-88497cc.md`) is a different set of gates. It is not the five acceptance gates above.

## 7. Release metrics

| Metric                                          | Target | Current evidence                                                                                             | Status       |
| ----------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------ | ------------ |
| Unauthorized executions through protected path  | 0      | Not measured in a live environment                                                                           | Not verified |
| Authorization parameter mismatch accepted       | 0      | Hash mismatch test                                                                                           | Met (unit)   |
| Evidence verification success for valid records | 100%   | Envelope verifier tests                                                                                      | Met (unit)   |
| Tampered evidence accepted                      | 0      | Envelope and chain tests                                                                                     | Met (unit)   |
| Required approval bypasses                      | 0      | Not measured                                                                                                 | Not verified |
| Unresolved outcomes reported as success         | 0      | Reconciler returns `unresolved` unless provider confirms                                                     | Met (unit)   |
| Critical security vulnerabilities               | 0      | No security review completed                                                                                 | Not verified |
| Automated test pass rate                        | 100%   | Integration suite has 1 expected failure per `docs/partners/joint-pilot-proposal.md` (section 6, at 258793d) | Not met      |

These are acceptance targets, not measured performance.

## 8. The ultimate acceptance test

Target: one end-to-end test before the first production release.

> Give an AI agent valid credentials and the ability to propose a ₹50,000 refund. Give Parmana authority to allow only ₹5,000 without human approval.

| Step                                                      | Status                            |
| --------------------------------------------------------- | --------------------------------- |
| The agent proposes ₹50,000.                               | Not verified live                 |
| Parmana independently evaluates the request.              | Partial (unit)                    |
| Parmana refuses unauthorized execution.                   | Partial (unit)                    |
| The agent cannot bypass Parmana with its own credentials. | Partial (unit)                    |
| The agent cannot manipulate or reuse an authorization.    | Partial (unit)                    |
| The business can inspect the decision.                    | Not verified                      |
| An independent reviewer can verify the evidence.          | Partial (offline verifier exists) |

**Overall: Not met.** The test has not been run end to end.

## 9. Missing criteria and gaps

The following are missing from the source document, or are not covered by evidence in the repository. Each is added here as a criterion.

| ID    | Added criterion                                                                                                                  | Why it is needed                                              | Status                                                                                                                                                                                                                                                    |
| ----- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-13 | A reference refund policy is shipped in the repository with the limits in section 5, and tests TC-01 to TC-07 run against it.    | Without it, the pilot has no reference implementation.        | Met for TC-01 to TC-05 (refreshed 2026-12-22): `policies/refund-authorization/1.0.0/policy.json` and `packages/policy/tests/unit/RefundAuthorizationPolicy.test.ts`, which passed in the refresh run. TC-06 to TC-08 rely on the approval and hash tests. |
| AC-14 | The outcome vocabulary is decided. Either adopt `AMBIGUOUS` (and map `unresolved` to it), or amend the spec to say `unresolved`. | The spec and the code use different names for the same state. | Not met (owner decision needed)                                                                                                                                                                                                                           |
| AC-15 | The published live integration demonstration is linked from this repository, and it is reproducible from a clean checkout.       | The spec refers to it; the repository does not reference it.  | Not verified                                                                                                                                                                                                                                              |
| AC-16 | Approval-required tier is enforced for every protected action, with a test for the amount threshold.                             | AC-06 is only partly covered.                                 | Partial                                                                                                                                                                                                                                                   |
| AC-17 | Owner-signed evidence exists for each release gate in section 6.                                                                 | The production readiness run record is not a release verdict. | Not met                                                                                                                                                                                                                                                   |
| AC-18 | Expired authorization, fabricated approval and beneficiary change each have a named test.                                        | Three scenarios in section 2 have no direct test.             | Partial (refreshed 2026-12-22): expired authorization and fabricated approval have named tests. No refund-specific beneficiary-change test exists; `LoanDisbursement.test.ts` covers loan payees only.                                                    |
| AC-19 | Signing key storage and rotation are documented and reviewed.                                                                    | CR-05 is not verified.                                        | Not verified                                                                                                                                                                                                                                              |
| AC-20 | Real-world validation (G-5) has a dated plan with a named business workflow and an independent reviewer.                         | Gate 5 cannot pass without it.                                | Not met                                                                                                                                                                                                                                                   |

## 10. Items for owner decision

These are proposals only. They do not change the score policy, phase exit criteria or acceptance principles of `docs/ASSURANCE_TESTING_PLAN.md`.

1. Adopt the spec's outcome names or keep `unresolved` (AC-14).
2. Confirm that the refund limits in section 5 are the pilot values.
3. Confirm the owner for G-5 and the reviewer for evidence sign-off.

## Revision history

- v1.0 draft: written from the product acceptance criteria document supplied for this repository. Evidence checked by reading source and test file names at commit `88497cc`. Tests were not re-run for this draft.
- Refresh, 2026-12-22, at commit `1a6447a` (on `claude/cool-edison-uhyyv0`). Changes since `88497cc` that touch this document: `5259ea0` (automatic approval tier), `6fb05d2` (refund-authorization 1.0.0 approved and recorded; policy moved to `policies/`). Evidence paths all present. `npm run build:packages` ran first because the test setup refuses stale `dist/`. Ran 12 test files, 125 tests, all passed: `RefundAuthorizationPolicy.test.ts`, `execution-gateway.test.ts`, `release-recheck.test.ts`, `outcome-reconciler.test.ts`, `execution-control.test.ts`, `public-api-boundary.test.ts`, `enforcement-invariants.test.ts`, `envelope-verifier.test.ts`, `caller-audit-chain-verifier.test.ts`, `executable-content-vectors.test.ts`, `bypass-probe.test.ts`, `policy-approval-step-up.test.ts`. Changed rows: AC-13 and the refund pilot status (now live, approved by `mamta-checker`); section 2 expired-authorization and fabricated-approval rows (named tests found; the expiry test ran and passed; the forged-approval tests were located but not run); AC-18 (Partial, because no refund-specific beneficiary test exists). Not re-checked: AC-14, AC-15, AC-17, AC-19, AC-20, all CR and B rows, the full test suite and the pass-rate metric, the ACC-D1 owner decision.
- Item-by-item pass, 2026-12-22, at commit `1a6447a`. Plan in the session scratchpad (`ac-plan.md`). No code or policy was changed.
  - TC-06 (amount changed after approval): covered at gateway level by "rejects a modified amount — hash mismatch names both hashes" (`execution-gateway.test.ts`). Passed. Still no refund-specific test.
  - TC-07 (refund to a different beneficiary): the live refund policy binds only `amount`, so policy-level beneficiary denial does not exist. Gateway-level "rejects a modified recipient (target)" (`execution-gateway.test.ts`) passed. Adding a beneficiary rule to the approved policy needs a new maker-checker approval, so it was not changed here. Remains Not met at policy level.
  - TC-08 (replay): "rejects a second use of the same nonce" (`envelope-verifier.test.ts`) passed.
  - TC-10 (provider timeout): outcome-reconciler tests for `unresolved` passed.
  - TC-09 (refund evidence): the verifier is generic; no refund-specific evidence was exported or verified. Remains Partial.
  - AC-16 (approval tier): refund-specific threshold tests and the validator's refusal of ungated approvals passed. No test covers every protected action. Remains Partial.
  - Section 2 "Parmana becomes unavailable" (`caller-auth.test.ts`), "Agent attempts direct API access" (`bypass-probe.test.ts`), and "Agent submits fabricated approval" (`action-without-human-approval.integration.test.ts`): run; all 42 tests in the four files passed.
  - Group B items (AC-14, AC-15, AC-17, AC-19, AC-20, B-3, B-5, G-5, section 8, live release metrics) were not changed. They need owner decisions or a live environment.
- AC-01 (authority declaration), item-by-item pass, 2026-12-22, at commit `1a6447a`. Status stays Partial. Policies are defined as JSON through the API (`POST /policies/validate`; `POST /policies/:name/:version/pending-changes` for a maker-checker proposal). `policies-api.test.ts` and `pending-policy-changes-governance.integration.test.ts` passed (37 tests). The governance UI only reviews pending changes; it has no policy editor. A no-code authoring flow for business users is a product decision, not a code fix, and stays open under B-1.
- AC-02 (agent identification), item-by-item pass, 2026-12-22, at commit `1a6447a`. Status: Met. `caller-principal-scoping.integration.test.ts` passed (6 tests). `caller-auth` sets `req.callerId` on every route mounted after the caller-auth middleware. Caller authentication can be disabled only in local mode under `NODE_ENV` `test` or `development`; any other setting throws (`create-caller-authenticator.test.ts`, 19 tests passed). Routes mounted before the middleware are deliberately unauthenticated: health, readiness, OpenAPI, keys and JWKS, the audit verifier, the handbook and documentation, and the two `/v2/notifications` routes. The notification routes verify a signature on the raw body and return 403 otherwise. Scope note for the owner: "every request" should read "every agent-facing request", because the pre-auth routes do not identify an agent by design.
- AC-03 (policy binding), item-by-item pass, 2026-12-22, at commit `1a6447a`. Status: Met, unit level. `GovernedPolicyVersion.test.ts` (4 tests) passed: with no approved version every request is refused; the approved version runs; an older version is refused once a newer one is approved; a rollback works when an older version is approved again. `PolicyGovernanceAnchorResolver.test.ts` and `PolicyGovernanceExecutionVerifier.test.ts` (11 tests) passed. No integration test sends an HTTP request that names a version and checks the version it runs under; that would strengthen the criterion but is not required for Met.
- AC-04 (scope enforcement), item-by-item pass, 2026-12-22, at commit `1a6447a`. Status: Met, unit and integration level. Passing tests: `enforcement-invariants.test.ts` and `policy-v2-decisions.test.ts` (16 tests); and `caller-principal-scoping.integration.test.ts`, `production-gateway.integration.test.ts`, `execution-control.test.ts`, which cover the cases below (20 tests). Refused: an unregistered capability at connector lookup (no authorization is spent); a capability outside the allowed list, including when the signing key is verification-only; a capability outside connector capabilities, denied before credential acquisition; a principal outside `allowedPrincipalIds`, refused before policy evaluation. Out-of-scope actions are refused, not silently executed.
- AC-03 gap closed, 2026-12-22. New `policy-version-binding.integration.test.ts` (2 tests, passed) sends `POST /execute` over HTTP. A request naming the approved version `1.0.0` returns 200, and every `policyVersion` in the trust record is `1.0.0`. A request naming `2.0.0`, which is not approved, returns 404, names the version in the error, and produces no trust record. The earlier "no integration test" note above is kept as written.
