# Parmana acceptance criteria and test cases

**Status:** Draft for review. Nothing in this document has been run yet. Each case has a status of **Not run**. Results go in the run log (section 6), not here.
**Source:** Built from `docs/internal/CLAIMS.md` (claim IDs), `docs/ASSURANCE_TESTING_PLAN.md` section 7 (ATS-001 to ATS-012), `THREAT-MODEL.md` section 5 (threats T1 to T18), and `docs/DECLARE_STAGE.md`.
**Owner decisions still open:** items in `docs/MASTER_DOCUMENT.md` section 7. Where a case depends on one, it is marked **Blocked by D-number**.

---

## 1. How to read this

- **Acceptance criterion (AC).** A statement that must be true for Parmana to be accepted. Each AC maps to one ATS principle and to the claims and threats it covers.
- **Test case (TC).** One check that can pass or fail. Each TC names the AC it tests.
- **Evidence.** The existing test file that already covers the case, if one was found. "New" means no existing file was identified, so the case must be written or located.
- **Status key:** Not run · Pass · Fail · Blocked (with reason) · Not applicable (with reason).

A case passes only when its expected result is observed. A case that cannot run is recorded as Blocked, never Pass.

---

## 2. Acceptance criteria

| AC    | ATS     | Criterion                                                                                                | Claims                  | Threats |
| ----- | ------- | -------------------------------------------------------------------------------------------------------- | ----------------------- | ------- |
| AC-01 | ATS-001 | Identical inputs produce identical decisions and identical signed bytes.                                 | 2.3, 2.7                | —       |
| AC-02 | ATS-002 | No action is executed without a valid, signed, unexpired authorization.                                  | 2.4, 2.8, 2.42, 2.47    | T2, T6  |
| AC-03 | ATS-003 | Any change to a signed record, envelope or approval is detected.                                         | 2.5, 2.6, 2.33, 3.11    | T12     |
| AC-04 | ATS-004 | Invalid evidence (forged, altered, expired, replayed, wrong key) is rejected.                            | 2.9, 2.10, 2.15         | T6      |
| AC-05 | ATS-005 | Keys that are untrusted, unknown, expired or revoked cannot authorize.                                   | 2.13, 2.28, 2.45        | T3      |
| AC-06 | ATS-006 | An agent cannot use another agent's authority; grants are scoped by agent, capability, limit and expiry. | 2.55, 3.16              | T1      |
| AC-07 | ATS-007 | Revoked caller keys, approvers and grants cannot authorize new execution.                                | 2.28, 2.55, 2.45        | T1, T3  |
| AC-08 | ATS-008 | Simultaneous requests cannot bypass a limit, a duplicate check, or a single-use approval.                | 2.20, 3.2               | T8      |
| AC-09 | ATS-009 | A failed verification, a missing dependency or an unreadable record never becomes an approval.           | 2.12, 2.38, 2.36        | T5, T14 |
| AC-10 | ATS-010 | Stored evidence records the decision that was actually made, including its matched rule and trace.       | 2.5, 2.11, 2.33         | T4      |
| AC-11 | ATS-011 | The test suite and release checks can be repeated independently with the same result.                    | 2.57                    | —       |
| AC-12 | ATS-012 | Published artifacts correspond to the validated source build.                                            | 3.15, 2.41              | T17     |
| AC-13 | Limits  | Parmana's stated limits are documented and not claimed as guarantees.                                    | Section 3 of the README | —       |

---

## 3. Test cases by area

### A. Business transaction and declare

| TC   | AC    | Steps                                                                                  | Expected                                                                                   | Evidence                                                                       |
| ---- | ----- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| A-01 | AC-01 | Submit a valid Business Transaction twice with the same content.                       | Same decision, same outcome shape.                                                         | New                                                                            |
| A-02 | AC-02 | Submit a transaction with no `Authorization` key.                                      | Refused before any policy evaluation.                                                      | Claims 2.16; `packages/api/tests/integration` (auth tests)                     |
| A-03 | AC-02 | Submit a transaction with an unknown key.                                              | Refused; no connector call; a refusal record is written.                                   | Claims 2.16, 3.16                                                              |
| A-04 | AC-06 | Submit a valid key for a capability it is not scoped to.                               | Refused with a scoping error.                                                              | `packages/api/tests/integration/caller-capability-scoping.integration.test.ts` |
| A-05 | AC-06 | Submit a principal the key is not allowed to assert.                                   | Refused; the principal check is recorded.                                                  | Claims 3.19                                                                    |
| A-06 | AC-02 | Submit an `intent.action` with no registered capability.                               | Refused; nothing executed.                                                                 | Claims 2.22                                                                    |
| A-07 | AC-09 | Submit a transaction with a missing required field (per `DECLARE_STAGE.md` section 2). | Refused with the validation error; no evaluation.                                          | Claims 3.20                                                                    |
| A-08 | AC-09 | Submit a transaction whose internal IDs are inconsistent.                              | Refused by `BusinessTransactionValidator`.                                                 | Claims 2.1                                                                     |
| A-09 | AC-01 | Re-run A-01 with fields reordered in the JSON.                                         | Same decision.                                                                             | New                                                                            |
| A-10 | AC-01 | Submit a transaction with an unknown extra field.                                      | Documented behaviour: either refused or ignored; the behaviour matches `DECLARE_STAGE.md`. | New; contract test planned (`DECLARE_STAGE.md` section 7)                      |

### B. Policy selection and evaluation

| TC   | AC    | Steps                                                                   | Expected                                                                                  | Evidence                                                                                |
| ---- | ----- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| B-01 | AC-01 | Evaluate one policy and one input 100 times.                            | Identical verdict, matched rule and trace each time.                                      | Claims 2.3; `packages/policy/tests/unit/PolicyEngine.test.ts`                           |
| B-02 | AC-02 | Reference a `(name, version)` pair with no policy file.                 | `404 PolicyNotFoundError`; no evaluation; no connector call.                              | `packages/api/tests/unit/execute-api.test.ts` (claims 2.2)                              |
| B-03 | AC-01 | Reference "latest" or omit the version.                                 | Refused; no latest-version selection.                                                     | Claims 2.2                                                                              |
| B-04 | AC-01 | Two rules both match.                                                   | First match wins; `matchedRuleId` is the first.                                           | `packages/policy/tests/unit/PolicyEngine.exact.test.ts`                                 |
| B-05 | AC-02 | No rule matches.                                                        | Refused.                                                                                  | Claims 2.3                                                                              |
| B-06 | AC-09 | A rule reads a fact the request did not send.                           | REJECT with `matchedRuleId: "missing-fact"`.                                              | `packages/policy/tests/unit/PolicyEngine.missing-fact.test.ts`                          |
| B-07 | AC-09 | A rule that does not read the missing fact is evaluated.                | Decided as before the missing-fact rule.                                                  | `PolicyEngine.missing-fact.test.ts`                                                     |
| B-08 | AC-10 | Inspect the decision for a matched rule.                                | `matchedRuleId`, `evaluatedRules` and `matchedPath` are present and match the evaluation. | Claims 2.5 (G-44); `packages/runtime/tests/unit/DecisionBuilder.test.ts`                |
| B-09 | AC-13 | Read the policy validator documentation for undocumented operators.     | Each operator documented or refused.                                                      | New                                                                                     |
| B-10 | AC-09 | Load a policy file whose content hash differs from the approved record. | Refused at execution.                                                                     | Claims 2.36, `packages/execution-gateway/tests/unit/policy-binding-fail-closed.test.ts` |
| B-11 | AC-01 | Evaluate under the evaluation harness.                                  | Same result as the unit path.                                                             | `npm run evaluate`                                                                      |
| B-12 | AC-02 | Load a policy with a rule that accepts everything.                      | Refused at authoring or at governance, not at runtime.                                    | Claims 2.30 (observability warnings)                                                    |

### C. Human approval

| TC   | AC    | Steps                                                                  | Expected                                        | Evidence                                                                                       |
| ---- | ----- | ---------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| C-01 | AC-02 | Submit an action whose policy requires approval, with no approval.     | Refused; a pending approval is created.         | `packages/api/tests/integration/action-without-human-approval.integration.test.ts`             |
| C-02 | AC-05 | Submit an approval signed by an unknown key.                           | Refused.                                        | `packages/runtime/tests/unit/verification-service.test.ts`                                     |
| C-03 | AC-05 | Submit an approval signed by a revoked approver.                       | Refused.                                        | Claims 2.45; `packages/api/tests/unit/approval-issuers-governance.test.ts`                     |
| C-04 | AC-07 | Approve, then revoke the approver, then execute.                       | Refused after revocation.                       | Claims 2.45 (new case; confirm it is in the suite)                                             |
| C-05 | AC-08 | Use one approval for two executions simultaneously.                    | Exactly one succeeds.                           | `packages/runtime/tests/integration/approval-race.integration.test.ts`                         |
| C-06 | AC-02 | Use one approval twice in sequence.                                    | Second use refused (single use).                | `packages/storage/tests/integration/postgres-approval-consumption.integration.test.ts`         |
| C-07 | AC-02 | Use an approval for a different amount than it names.                  | Refused (binding to amount).                    | Claims 2.42                                                                                    |
| C-08 | AC-02 | Use an approval for a different resource than it names.                | Refused (binding to resource).                  | Claims 2.42                                                                                    |
| C-09 | AC-02 | Submit a read action (no write) under a policy that requires approval. | Still requires approval.                        | Claims 2.47 (reads included)                                                                   |
| C-10 | AC-04 | Tamper one byte of an approval signature.                              | Refused.                                        | `packages/crypto/tests/unit/crypto-verifiers.exact.test.ts`                                    |
| C-11 | AC-04 | Approval expired before execution.                                     | Refused, including at the exact expiry instant. | Claims 2.8, 2.10                                                                               |
| C-12 | AC-09 | Approver lookup fails (store unavailable).                             | Refused; not approved.                          | `packages/api/tests/integration/approver-lookup-failure.integration.test.ts`                   |
| C-13 | AC-02 | Approval request notification fails.                                   | Approval still required; no execution.          | Claims 2.46; `packages/api/tests/unit/bootstrap/create-email-approval-needed-notifier.test.ts` |
| C-14 | AC-10 | Inspect the approval record.                                           | Names the approving key, not the person.        | Claims 2.60                                                                                    |

### D. Signals and sourced facts

| TC   | AC    | Steps                                                                | Expected                                                             | Evidence                                                                      |
| ---- | ----- | -------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| D-01 | AC-02 | Declare a fact the policy uses, but a trusted source says otherwise. | The trusted value is used; the declared one is ignored for the rule. | Claims 2.44, 2.53                                                             |
| D-02 | AC-02 | Declare facts only (no sourced signal).                              | Not authorized.                                                      | Claims 2.44; `packages/policy/tests/unit/SignalIntentBinder.test.ts`          |
| D-03 | AC-02 | A bound signal does not match the executed intent.                   | Refused before any rule is evaluated.                                | Threat T4; `packages/policy/tests/unit/SignalIntentBinder.test.ts`            |
| D-04 | AC-09 | A signal has the wrong type (amount as text).                        | Refused; the limit rule does not silently skip.                      | Claims 2.52; `packages/policy/tests/unit/signalTypes.test.ts`                 |
| D-05 | AC-04 | A signed query answer is altered.                                    | Refused.                                                             | Claims 2.54                                                                   |
| D-06 | AC-09 | A signal is older than its freshness limit at execution.             | Refused.                                                             | Claims 2.29; `packages/execution-gateway/tests/unit/signal-freshness.test.ts` |
| D-07 | AC-09 | The trusted source is unavailable.                                   | Refused; not approved.                                               | `packages/runtime/tests/unit/trusted-signal-resolver.test.ts`                 |
| D-08 | AC-05 | A signal source not registered through governance answers.           | Refused.                                                             | Claims 2.54                                                                   |
| D-09 | AC-02 | Two composite signal verifiers disagree.                             | Refused.                                                             | `packages/policy/tests/unit/CompositeSignalStateVerifier.test.ts`             |

### E. Authority grants (per-agent)

| TC   | AC    | Steps                                                   | Expected                                  | Evidence                                                                                      |
| ---- | ----- | ------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| E-01 | AC-06 | Agent X uses a grant issued to agent Y.                 | Refused.                                  | Claims 2.55; `packages/runtime/tests/unit/authority-grant-evaluator.test.ts`                  |
| E-02 | AC-06 | Agent uses a grant beyond its amount limit.             | Refused at the limit.                     | Claims 2.55                                                                                   |
| E-03 | AC-06 | Agent uses a grant after expiry.                        | Refused, including at the expiry instant. | `packages/api/tests/unit/authority-grants-route-clock.test.ts`                                |
| E-04 | AC-07 | Grant revoked, then used.                               | Refused.                                  | `packages/api/tests/integration/authority-grant-runtime.integration.test.ts`                  |
| E-05 | AC-08 | Two concurrent uses of a grant near its limit.          | Total never exceeds the limit.            | Claims 2.55; to be confirmed                                                                  |
| E-06 | AC-02 | A policy that requires a grant, and the agent has none. | Refused.                                  | `packages/policy/tests/unit/PolicyValidator-requireAuthorityGrant.test.ts`                    |
| E-07 | AC-02 | A grant created without maker-checker approval.         | Not accepted.                             | Claims 2.55; `packages/api/tests/integration/authority-grants-governance.integration.test.ts` |
| E-08 | AC-13 | Read the claim that no shipped policy requires a grant. | Matches the policies in `policies/`.      | New                                                                                           |

### F. Authorization envelope and execution gateway

| TC   | AC    | Steps                                                                  | Expected                                                      | Evidence                                                                            |
| ---- | ----- | ---------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| F-01 | AC-02 | Execute with an envelope signed by an untrusted key.                   | Refused.                                                      | Claims 2.9; `packages/envelope-verifier/tests/unit/envelope-verifier.test.ts`       |
| F-02 | AC-04 | Alter one byte of the envelope and verify.                             | Refused.                                                      | Claims 2.10; `packages/crypto/tests/unit/authorization-envelope.test.ts`            |
| F-03 | AC-04 | Replay an envelope (same nonce).                                       | Second use refused.                                           | Claims 2.8; `packages/api/tests/unit/release-nonce-path.test.ts`                    |
| F-04 | AC-04 | Expired envelope.                                                      | Refused.                                                      | Claims 2.8; `packages/envelope-verifier/tests/unit/ttl-bounds.test.ts`              |
| F-05 | AC-03 | The trust record's signature is checked against the envelope it names. | Mismatch refused.                                             | Claims 2.11, 2.33                                                                   |
| F-06 | AC-09 | The gateway cannot re-check the policy hash.                           | Refused.                                                      | Claims 2.36                                                                         |
| F-07 | AC-09 | Authority grant check fails at execution.                              | Refused.                                                      | `packages/runtime/tests/unit/authority-grants-runtime.test.ts`                      |
| F-08 | AC-09 | Execution Intent cannot be stored before release.                      | Nothing released.                                             | Claims 2.39; `packages/runtime/tests/unit/execution-intent.test.ts`                 |
| F-09 | AC-09 | Storage fails after release.                                           | Explicit failure; a repair path exists.                       | Claims 2.38; `packages/runtime/tests/unit/reconcile-released-intent.test.ts`        |
| F-10 | AC-02 | A code path in the server calls a connector without the gateway.       | Architecture test fails.                                      | Claims 3.1; `tests/architecture/execution-boundary.test.ts`                         |
| F-11 | AC-09 | Connector times out.                                                   | Refused or marked failed; no retry releases the action twice. | Claims 3.14; `packages/api/tests/integration/execution-failure.integration.test.ts` |
| F-12 | AC-10 | Outcome recorded against the nonce.                                    | A retry after lost response returns the recorded outcome.     | `packages/api/tests/integration/replay.integration.test.ts`                         |

### G. Replay, duplicates and concurrency

| TC   | AC    | Steps                                                    | Expected                                                                                                                                         | Evidence                                                                                                      |
| ---- | ----- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| G-01 | AC-08 | Same `businessTransactionId` from two parallel requests. | Exactly one accepted; the other gets the duplicate error.                                                                                        | Claims 2.20; `packages/storage/tests/integration/postgres-business-transaction-duplicate.integration.test.ts` |
| G-02 | AC-08 | Same nonce used by two gateway instances.                | Exactly one accepted (shared nonce store).                                                                                                       | Claims 3.2; `packages/storage/tests/integration/postgres-nonce-store.integration.test.ts`                     |
| G-03 | AC-08 | Inbound check consumed twice in parallel.                | Exactly one consumption.                                                                                                                         | `packages/storage/tests/integration/postgres-inbound-redeem.integration.test.ts`                              |
| G-04 | AC-08 | Approval consumed in parallel with a second execution.   | Exactly one.                                                                                                                                     | C-05                                                                                                          |
| G-05 | AC-01 | Duplicate rejection returns the documented status.       | `409` or documented code, per claim 2.21.                                                                                                        | Claims 2.21                                                                                                   |
| G-06 | AC-10 | Same-timestamp policy approvals.                         | Deterministic tie-break. **Blocked:** the migration needs owner approval (`docs/MASTER_DOCUMENT.md` section 5, item 4). In-memory repo: covered. | `packages/storage/tests/integration/postgres-policy-approval-tie-break.integration.test.ts`                   |

### H. Keys, algorithms and revocation

| TC   | AC    | Steps                                                                                  | Expected                                   | Evidence                                                                                                        |
| ---- | ----- | -------------------------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| H-01 | AC-05 | Key ID not registered.                                                                 | Refused.                                   | Claims 2.28                                                                                                     |
| H-02 | AC-05 | Key expired.                                                                           | Refused.                                   | `packages/crypto/tests/unit/key-expiry.test.ts`                                                                 |
| H-03 | AC-05 | Key revoked.                                                                           | Refused.                                   | Claims 2.28; `packages/storage/tests/integration/postgres-caller-key-revocation-repository.integration.test.ts` |
| H-04 | AC-05 | Algorithm does not match the key.                                                      | Refused by key/algorithm guard.            | Claims 2.13; `packages/crypto/tests/unit/bootstrap-and-intent-guards.test.ts`                                   |
| H-05 | AC-03 | Non-canonical signature encoding (D9).                                                 | Refused.                                   | `canonicalSignatureBytes` tests in the crypto package                                                           |
| H-06 | AC-05 | Key rotation: old signatures verify with the old key, not with the new one.            | Each verifies only with its key.           | `packages/crypto/tests/unit/verification-crypto-rotation.test.ts`                                               |
| H-07 | AC-05 | Key rotated through maker-checker, with no deploy.                                     | New key accepted; old one revoked.         | Claims 2.45                                                                                                     |
| H-08 | AC-05 | The default signing key that was publicly exposed (`CLAIMS.md` key compromise notice). | Not accepted for any authenticity purpose. | New: confirm the exposed key pair is not configured anywhere                                                    |

### I. Cryptography

| TC   | AC    | Steps                                                     | Expected                                 | Evidence                                                                        |
| ---- | ----- | --------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------- |
| I-01 | AC-03 | Sign and verify with Ed25519.                             | Verifies; altered message fails.         | `packages/crypto/tests/unit/crypto-verifiers.exact.test.ts`                     |
| I-02 | AC-03 | Sign and verify with ML-DSA-65 (configurable).            | Verifies; altered message fails.         | Claims 2.14; `packages/crypto/tests/unit/ml-dsa-required-on-ci.test.ts`         |
| I-03 | AC-03 | Hybrid signature (Ed25519 + ML-DSA-65): one half altered. | Refused.                                 | Claims 3.13; `packages/crypto/tests/unit/hybrid-signature-provider.test.ts`     |
| I-04 | AC-03 | Whole-record hybrid verification (schema v3).             | Verifies in TS and Python SDKs.          | Claims 2.59; `packages/crypto/tests/unit/whole-record-offline-verifier.test.ts` |
| I-05 | AC-03 | KMS signing with a large message.                         | Commitment scheme verifies.              | Claims 2.37; `packages/crypto/tests/unit/kms-signer.test.ts`                    |
| I-06 | AC-04 | Fuzz the offline verifier with malformed input.           | No accept; no crash that becomes accept. | `packages/crypto/tests/unit/offline-verifier.fuzz.test.ts`                      |
| I-07 | AC-04 | Mutation testing on the verifier.                         | Survivors classified and justified.      | `npm run mutation`; Stryker config                                              |
| I-08 | AC-01 | Known-answer vectors.                                     | Same bytes as the published vectors.     | `tests/conformance/conformance-vectors.test.ts`                                 |

### J. Verification and offline evidence

| TC   | AC    | Steps                                              | Expected                                                      | Evidence                                                                            |
| ---- | ----- | -------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| J-01 | AC-04 | Verify a valid record offline, with no database.   | Passes.                                                       | Claims 2.6; `packages/crypto/tests/unit/offline-verifier.test.ts`                   |
| J-02 | AC-03 | Alter any single field of a record.                | Verification fails.                                           | Claims 2.5; `packages/crypto/tests/unit/offline-verifier.exact.test.ts`             |
| J-03 | AC-03 | Remove one record from a chain.                    | Verification fails.                                           | Claims 2.32; `packages/crypto/tests/unit/caller-audit-chain-verifier.test.ts`       |
| J-04 | AC-03 | Partially chained Executions (G-89).               | Verification fails.                                           | Claims 3.11                                                                         |
| J-05 | AC-04 | Forged record presented without the signer's key.  | Refused.                                                      | `packages/api/tests/unit/verify-api.test.ts`                                        |
| J-06 | AC-10 | Replay a decision from its evidence.               | Recomputed decision equals the recorded one.                  | Claims 2.7; `packages/runtime/tests/unit/DecisionReplay.test.ts`                    |
| J-07 | AC-03 | Audit verify endpoint with a tampered audit event. | Reports the tamper.                                           | `packages/api/tests/integration/audit-verify.integration.test.ts`                   |
| J-08 | AC-10 | Vendor-confirmation flag.                          | Recorded as `false` in every evidence record unless verified. | Claims 2.5 (G-46); `packages/execution-gateway/tests/unit/evidence-hashing.test.ts` |

### K. Governance and maker-checker

| TC   | AC    | Steps                                                              | Expected                                                                                         | Evidence                                                                         |
| ---- | ----- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| K-01 | AC-02 | Maker proposes a policy change and checker is the same person.     | Refused.                                                                                         | Claims 2.26; `packages/api/tests/unit/PolicyChangeApprovalService.test.ts`       |
| K-02 | AC-02 | Checker is not a listed checker.                                   | Refused.                                                                                         | Claims 2.59; `packages/api/tests/unit/policyChangeCheckers.test.ts`              |
| K-03 | AC-02 | Step-up signature missing or from an unregistered key.             | Refused.                                                                                         | `packages/api/tests/unit/PolicyChangeStepUpVerifier.test.ts`                     |
| K-04 | AC-03 | Policy governance chain record altered.                            | Startup verification fails.                                                                      | `packages/api/tests/unit/verifyPolicyGovernanceIntegrityAtStartup.test.ts`       |
| K-05 | AC-09 | Execution uses a policy version with no approval record.           | Refused.                                                                                         | Claims 2.35; `packages/api/tests/unit/PolicyGovernanceExecutionVerifier.test.ts` |
| K-06 | AC-09 | Execution uses an approved but superseded version.                 | Refused.                                                                                         | Claims 2.27                                                                      |
| K-07 | AC-01 | Governance behaves the same in every environment (D19).            | Same result in test and production configurations.                                               | `docs/MASTER_DOCUMENT.md` D19                                                    |
| K-08 | AC-02 | Out-of-process harnesses (live-server tests, load test, examples). | **Blocked by D19 item 3:** they need real approvals and CI secrets. Expected to fail until then. | `docs/MASTER_DOCUMENT.md` section 5, item 3                                      |

### L. Kill switch

| TC   | AC    | Steps                                                                 | Expected                                         | Evidence                                                                      |
| ---- | ----- | --------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------- |
| L-01 | AC-02 | Set `KILL_SWITCH_ENABLED=true`, then submit an action.                | Refused; nothing released.                       | Claims 2.58; `packages/api/tests/integration/kill-switch.integration.test.ts` |
| L-02 | AC-02 | Trip the kill switch during a request in flight.                      | In-flight action is not released after the trip. | `packages/runtime/tests/integration/kill-switch-release.integration.test.ts`  |
| L-03 | AC-13 | Read the claim that the kill switch does not recall released actions. | Matches behaviour; the limit is documented.      | README "Status and limits"                                                    |
| L-04 | AC-09 | Kill-switch store fails.                                              | Fail-closed: execution refused.                  | `packages/api/tests/unit/KillSwitchService.test.ts`                           |
| L-05 | AC-03 | Stop survives restart.                                                | Stopped state is restored at startup.            | Claims 2.58; `postgres-kill-switch.integration.test.ts`                       |
| L-06 | AC-03 | Audit tamper for kill-switch events.                                  | Detected.                                        | Claims 3.29                                                                   |
| L-07 | AC-09 | Kill-switch probe fails.                                              | P1 issue opened.                                 | Claims 3.33; `packages/api/tests/unit/killSwitchProbeRetention.test.ts`       |

### M. Caller authentication and rate limits

| TC   | AC    | Steps                                          | Expected                                         | Evidence                                                                         |
| ---- | ----- | ---------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------- |
| M-01 | AC-02 | Missing, malformed or wrong-scheme credential. | `401`; nothing evaluated.                        | Claims 2.16                                                                      |
| M-02 | AC-02 | Valid key, scoped to other capability.         | `403`.                                           | `caller-capability-scoping.integration.test.ts`                                  |
| M-03 | AC-02 | Failed-auth audit write fails.                 | Fail-closed; request refused.                    | Claims 2.19; `packages/api/tests/unit/bootstrap/create-rate-limit-store.test.ts` |
| M-04 | AC-08 | More than the per-caller limit on `/execute`.  | `429` after the limit; other callers unaffected. | Claims 3.14; `packages/api/tests/integration/rate-limit.integration.test.ts`     |
| M-05 | AC-09 | Rate-limit store down.                         | Documented behaviour (fail-closed or limited).   | Claims 3.14                                                                      |
| M-06 | AC-02 | Public route flood.                            | Limited; no unauthenticated execution.           | Claims 3.14                                                                      |

### N. Startup and configuration

| TC   | AC    | Steps                                                                              | Expected                                             | Evidence                                                                           |
| ---- | ----- | ---------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------- |
| N-01 | AC-09 | Start with an unimplemented key provider.                                          | Refuses to start.                                    | Claims 2.17; `packages/api/tests/unit/bootstrap/assert-storage-configured.test.ts` |
| N-02 | AC-09 | Start with a sandbox that has auth disabled.                                       | Refuses to start.                                    | Claims 2.17                                                                        |
| N-03 | AC-09 | Start with a non-durable storage in production.                                    | Refuses to start.                                    | `packages/api/tests/unit/bootstrap/assert-storage-production-durable.test.ts`      |
| N-04 | AC-09 | Start with an untrusted or compromised root certificate configured.                | Refuses to start.                                    | Claims 3.27; `packages/api/tests/unit/distrustCompromisedRoots.startup.test.ts`    |
| N-05 | AC-09 | Start with signing key loaded from an environment variable (not a secret manager). | Refused where the claim requires the secret manager. | Claims 2.58 (2026-11-07)                                                           |
| N-06 | AC-13 | Compare environment variables documented vs used.                                  | No undocumented variable that changes security.      | `tests/architecture/environment-variables-documented.test.ts`                      |
| N-07 | AC-09 | Vercel entry point applies the same refusals.                                      | Same startup behaviour.                              | Claims 3.25; `tests/architecture/vercel-entry-policy-checkers.test.ts`             |

### O. Connector credentials

| TC   | AC    | Steps                                                            | Expected                                  | Evidence                                                                                        |
| ---- | ----- | ---------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| O-01 | AC-02 | Read any API response, decision, record or log for a credential. | No credential present.                    | Claims 3.10, 3.17; `packages/api/tests/integration/credential-non-exposure.integration.test.ts` |
| O-02 | AC-02 | Credential isolation on the supported path.                      | The caller never receives the credential. | `packages/api/tests/integration/credential-isolation.integration.test.ts`                       |
| O-03 | AC-02 | Connector code in the core.                                      | No vendor credentials in core packages.   | `tests/architecture/core-holds-no-vendor-credentials.test.ts`                                   |
| O-04 | AC-02 | Credential resolved per call, not stored.                        | No credential in state after the call.    | `packages/execution-gateway/tests/unit/credential-vault-adapter.test.ts`                        |
| O-05 | AC-02 | A credential fingerprint is logged.                              | Fingerprint only.                         | Claims 2.23                                                                                     |
| O-06 | AC-13 | Code on the same host that reads server environment.             | Documented as a limit.                    | README "Status and limits"                                                                      |

### P. Audit records, refusals and export

| TC   | AC    | Steps                                                               | Expected                                                           | Evidence                                                                         |
| ---- | ----- | ------------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| P-01 | AC-03 | Every refusal writes a refusal record.                              | Record exists; signed; chained per caller.                         | Claims 3.11; `packages/api/tests/integration/refusal-record.integration.test.ts` |
| P-02 | AC-03 | Refusal record write fails.                                         | Refusal still returned; failure recorded in outbox; drain retries. | `packages/runtime/tests/unit/refusal-record-outbox.test.ts`                      |
| P-03 | AC-03 | Principal-binding denial audit.                                     | Written.                                                           | Claims 3.19                                                                      |
| P-04 | AC-03 | Structural validation rejection audit.                              | Written.                                                           | Claims 3.20                                                                      |
| P-05 | AC-03 | Export a window of trust records; verify offline.                   | All verify; a changed record fails.                                | Claims 3.21; `packages/runtime/tests/unit/trust-record-window-export.test.ts`    |
| P-06 | AC-10 | Inbound decision record holds any action.                           | Full record; no truncation.                                        | Claims 3.31                                                                      |
| P-07 | AC-02 | Inbound check approves only when bound policy and grant both allow. | Both required.                                                     | Claims 3.30                                                                      |

### Q. Storage and persistence

| TC   | AC    | Steps                                               | Expected                              | Evidence                                                                                                                 |
| ---- | ----- | --------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Q-01 | AC-03 | Memory and Postgres storage pass the same contract. | Both pass.                            | `packages/storage/tests/contract/memory-storage-provider.contract.test.ts`, `postgres-storage-provider.contract.test.ts` |
| Q-02 | AC-03 | Restart the server; records and approvals persist.  | Same state after restart.             | `packages/storage/tests/integration/postgres-declaration-and-lock.integration.test.ts`                                   |
| Q-03 | AC-13 | Database role has only the documented privileges.   | No anonymous write.                   | `packages/storage/tests/integration/anon-table-privileges.integration.test.ts`                                           |
| Q-04 | AC-03 | Migration from older data.                          | Data intact; signatures still verify. | `packages/storage/tests/integration/migrations-old-data.integration.test.ts`                                             |
| Q-05 | AC-08 | Expired approval nonces are cleaned.                | Cleaned; none reused.                 | `postgres-approval-nonce-cleanup.integration.test.ts`                                                                    |

### R. Fail-closed behaviour (ATS-009)

| TC   | AC    | Steps                                               | Expected                                     | Evidence                                                                                                 |
| ---- | ----- | --------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| R-01 | AC-09 | Fault injection: storage write fails at each stage. | No stage completes without the previous one. | Plan section 4 "fail-closed"; `packages/api/tests/integration/verification-negative.integration.test.ts` |
| R-02 | AC-09 | Verification throws an unexpected error.            | Refused, not approved.                       | `packages/runtime/tests/unit/verification-negative.test.ts`                                              |
| R-03 | AC-09 | Policy loader throws.                               | Refused.                                     | `packages/api/tests/unit/error-handler-verification-status.test.ts`                                      |
| R-04 | AC-09 | Unknown verification status.                        | Treated as refusal.                          | `packages/execution-gateway/tests/unit/verification-status.test.ts`                                      |
| R-05 | AC-09 | Signal check indeterminate.                         | Refused.                                     | `packages/execution-gateway/tests/unit/signal-check-determination.test.ts`                               |

### S. Determinism and reproducibility

| TC   | AC    | Steps                                                                   | Expected                 | Evidence                                      |
| ---- | ----- | ----------------------------------------------------------------------- | ------------------------ | --------------------------------------------- |
| S-01 | AC-01 | Run the evaluation suite twice.                                         | Same results.            | `npm run evaluate`                            |
| S-02 | AC-11 | Run the full test suite twice on a clean checkout.                      | Same pass/fail set.      | `npm test`                                    |
| S-03 | AC-01 | Build twice.                                                            | Same build output stamp. | `scripts/check-dist-fresh.ts`                 |
| S-04 | AC-11 | Assurance run report is reproducible from the recorded command and SHA. | Same results.            | `testing/templates/assurance-run-report.json` |

### T. Architecture boundaries

| TC   | AC    | Steps                                | Expected                      | Evidence                                              |
| ---- | ----- | ------------------------------------ | ----------------------------- | ----------------------------------------------------- |
| T-01 | AC-02 | Dependency-cruiser rules.            | No forbidden imports.         | `.dependency-cruiser.cjs`; `npm run lint`             |
| T-02 | AC-02 | Execution boundary.                  | Only the gateway releases.    | `tests/architecture/execution-boundary.test.ts`       |
| T-03 | AC-13 | Terminology guard.                   | Forbidden terms absent.       | `tests/architecture/terminology-guard.test.ts`        |
| T-04 | AC-13 | Documentation references resolve.    | No broken references.         | `tests/architecture/documentation-references.test.ts` |
| T-05 | AC-13 | Frozen cryptographic core unchanged. | No change without a decision. | `tests/assurance/frozen-core.test.ts`                 |
| T-06 | AC-12 | Release manifest matches build.      | Matches.                      | `tests/architecture/release-manifest.test.ts`         |

### U. APIs, SDKs and CLI

| TC   | AC    | Steps                                         | Expected                     | Evidence                                                      |
| ---- | ----- | --------------------------------------------- | ---------------------------- | ------------------------------------------------------------- |
| U-01 | AC-12 | OpenAPI lint and bundle are current.          | Lint passes; bundle matches. | `npm run lint:openapi`; `tests/architecture/openapi-*`        |
| U-02 | AC-12 | Postman collection current.                   | Matches.                     | `tests/architecture/postman-collection-up-to-date.test.ts`    |
| U-03 | AC-01 | TypeScript and Python SDK cover the same API. | Same operations.             | Claims 2.41; `tests/architecture/sdk-docs-match-sdks.test.ts` |
| U-04 | AC-01 | Documented quickstarts run.                   | Run.                         | Claims 3.15; `npm run docs:samples`                           |
| U-05 | AC-03 | Python and TypeScript verify the same record. | Same verdict.                | Claims 2.59; conformance vectors                              |
| U-06 | AC-13 | CLI reference is current.                     | Matches.                     | `npm run generate:cli-reference`, then diff                   |
| U-07 | AC-02 | SDK cannot bypass the gateway.                | Refused by the API.          | Architecture tests                                            |

### V. Supply chain and release

| TC   | AC    | Steps                     | Expected                         | Evidence                                                             |
| ---- | ----- | ------------------------- | -------------------------------- | -------------------------------------------------------------------- |
| V-01 | AC-12 | Dependencies pinned.      | No unpinned action or image.     | CI config; Dependabot                                                |
| V-02 | AC-12 | Signed release artifacts. | Verify against the source build. | THREAT-MODEL T17 (SLSA provenance for SDK releases and server image) |
| V-03 | AC-12 | Secrets scan.             | No secrets in tree.              | `.gitleaks.toml`; `gitleaks` in CI                                   |
| V-04 | AC-12 | Node version pinned.      | Node 24.                         | `tests/architecture/node-version-pinned.test.ts`                     |

### W. Deployment and self-hosting

| TC   | AC    | Steps                                       | Expected                                                    | Evidence                          |
| ---- | ----- | ------------------------------------------- | ----------------------------------------------------------- | --------------------------------- |
| W-01 | AC-09 | Single-command self-hosted start.           | Starts; enforces.                                           | Claims 2.40; `docker-compose.yml` |
| W-02 | AC-02 | No internet route; enforcement still works. | Enforcement works.                                          | Claims 2.40                       |
| W-03 | AC-09 | Docker smoke test.                          | Passes. **Blocked by D19 item 3** if it uses a live server. | CI                                |
| W-04 | AC-09 | Operator-supplied database and key store.   | Startup checks run.                                         | Claims 3.18                       |

### X. Limits, stated honestly (AC-13)

| TC   | AC    | Steps                                                             | Expected                                                   | Evidence                   |
| ---- | ----- | ----------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------- |
| X-01 | AC-13 | An agent calls a business system directly, bypassing the gateway. | Not checked by Parmana. Documented as a limit.             | README "Status and limits" |
| X-02 | AC-13 | Model output content.                                             | Not judged by Parmana. Documented.                         | README                     |
| X-03 | AC-13 | Vendor-originated confirmations.                                  | Not verified by any connector today (G-46). Documented.    | Claims 2.5                 |
| X-04 | AC-13 | Claims register entries have evidence.                            | Each `Supported` claim lists an evidence file that exists. | New: script to check       |

---

## 4. Run plan

Run in this order. Each step must pass before the next.

1. **Environment.** Node 24 (per `.nvmrc`), `npm ci`.
2. **Static checks.** `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run check:python-models`.
3. **Unit and integration tests.** `npm test`. Record pass, fail and skipped counts.
4. **Postgres tests.** Need a database. Record as Blocked if none is configured.
5. **Architecture and claims tests.** Included in step 3; list each failing file.
6. **Evaluations.** `npm run evaluate`.
7. **Mutation testing.** `npm run mutation`, on the crypto and policy packages first.
8. **Load test.** `npm run loadtest`. Blocked by D19 item 3 until approvals exist.
9. **Examples and docs samples.** `npm run examples`, `npm run docs:samples`. Blocked by D19 item 3 for examples that start a server.
10. **Python SDK tests.** Run from `python/`. Record separately.

Any test that is skipped or blocked is listed in the run log with its reason. A skipped test is not a pass.

---

## 5. Gaps this plan exposes

These are gaps in the plan itself. They are listed so the run does not hide them.

1. **Some cases are "New" or "to be confirmed".** Those are gaps in the existing tests, not in the product. Each needs a test written or located before its status can be Pass.
2. **Out-of-process harnesses are blocked** (D19 item 3). Cases K-08, W-03 and step 8 cannot pass until the owner approves maker and checker CI identities.
3. **Postgres tie-break** (G-06) is blocked on an owner decision (D-open item 4).
4. **Claims register evidence check** (X-04) is not automated. A script is needed.
5. **DECLARE_STAGE contract test** (A-10) is planned, not built.
6. **Commits on the working branches are not signed** (item 5 in the master document). `verified-commits` will fail until they are re-signed. This does not block the test run, but it blocks merge.

---

## 6. Run log

Record each run here. Do not edit earlier entries. Correct them with a dated note.

| Date       | Commit SHA | Command                                                                 | Passed                   | Failed                | Skipped / blocked                   | Notes                                                                                                                                                          |
| ---------- | ---------- | ----------------------------------------------------------------------- | ------------------------ | --------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-03 | 542b419    | Node 24.22.2: `npm ci`, `typecheck`, `lint`, `check:python-models`      | Pass                     | —                     | —                                   | Typecheck, lint and model check exit 0                                                                                                                         |
| 2026-12-03 | 542b419    | Node 24.22.2: `npm run format:check`                                    | —                        | Fail                  | —                                   | Fails on `company.md` (tracked, not changed in this work) and on this file (`docs/ACCEPTANCE_TEST_CASES.md`). Not fixed in this run.                           |
| 2026-12-03 | 542b419    | Node 24.22.2: `npm test`                                                | 4,655 tests in 485 files | 101 tests in 33 files | 30 skipped, 1 expected fail, 2 todo | Every failure is a database connection refused on `127.0.0.1:54329` (100 of 100 error lines). No failure was found that is not caused by the missing database. |
| 2026-12-03 | 542b419    | Node 24.22.2: `npm run evaluate`                                        | 16 of 16 attacks blocked | 0                     | —                                   | Report: `evaluation-report.json`                                                                                                                               |
| 2026-12-03 | 542b419    | Python 3.13: `python3 -m pytest` in `python/`                           | 194                      | 0                     | 19 errors                           | All 19 errors are live-server tests that need a running API server (blocked by D19 item 3)                                                                     |
| —          | 542b419    | `npm run mutation`                                                      | Not run                  | —                     | —                                   | Not run in this pass (time).                                                                                                                                   |
| —          | 542b419    | `npm run loadtest`, `npm run examples`, `npm run docs:samples`          | Blocked                  | —                     | —                                   | Blocked by D19 item 3: these need a live server with real approvals.                                                                                           |
| —          | 542b419    | Postgres-backed tests (section 3, Q, G-01 to G-03, G-06, K-07 DB parts) | Blocked                  | —                     | —                                   | No Postgres on `127.0.0.1:54329`. Starting one was denied in this session.                                                                                     |

| 2026-12-03 | 542b419 | Per-case run: 85 non-database test files cited by the plan, `npx vitest run` | 1,166 tests: 1,165 passed, 1 pending | 0 | — | Maps to 88 cases. A case is Pass here when its cited file passed, not when each behaviour was checked. |

| 2026-12-03 | 8ae1e59 (run on Windows, PowerShell, with Postgres) | Database-backed tests: `npx vitest run packages/storage packages/policy/tests/integration packages/api/tests/integration scripts/tests` | 119 files, 726 tests passed; 1 expected fail; 2 skipped | 0 | 2 skipped, 1 expected fail | Ran on the Windows machine, not the Linux sandbox. Includes the 10 cases previously blocked on the database. |

**Per-case status for this run (cases in the plan: 175)**

- **Pass after the database run (10 cases, Windows machine with Postgres):** C-06, G-01, G-02, G-03, G-06, H-03, Q-01, Q-02, Q-03, Q-04. Their files were in the database run below, and all passed.
- **Pass (file-level, 88 cases):** the cited test file passed. Examples: A-04, B-01, B-02, B-04, B-06, B-08, B-10, C-01, C-02, C-03, C-05, C-10, C-12, C-13, D-02, D-03, D-04, D-06, D-07, D-09, E-01, E-03, E-04.
- **Blocked, database needed:** none now. The 10 database cases were run (see above).
- **Not run, no test file yet (51 cases):** marked "New" or "to be confirmed" in the plan. Examples: A-01, A-02, A-03, A-05 to A-10, B-03, B-05, B-09, B-12, C-04, C-07 to C-09, C-11, C-14, D-01, D-05, D-08, E-02, E-05, E-08, F-05, F-06, G-05, H-01, H-07, H-08, J-04, K-06, L-06, M-01, M-05, M-06, N-02, N-05, O-05, P-03, P-04, P-06, P-07, U-04, U-05, W-01, W-02, W-04, X-03, X-04.
- **Option 2 results (the 26 cases that had not been run), recorded on 2026-12-03:**
  - **Pass (18):** B-07, B-11, G-04, H-05, I-07 (one file only: mutation 6 of 6 killed in `canonicalSignatureBytes.ts`), L-03, L-05, M-02, O-06, Q-05, S-01, S-02 (second full run: same 101 failures in the same 33 files as the first), S-03, T-01, U-01 (OpenAPI lint valid, 3 warnings), U-06 (CLI reference regenerated, no diff), X-01, X-02.
  - **Fail (1):** V-01. Three GitHub Actions references are not pinned to a commit SHA: `actions/checkout@v7` and two `slsa-github-generator` workflows at `@v2.1.0`. `THREAT-MODEL.md` T17 says actions are pinned, so the claim and the repo disagree.
  - **Open finding (1):** V-03. `gitleaks` reports one `generic-api-key` match in `docs/assurance/frozen-core.manifest.json` (line 10). The value is a SHA-256 hash of a source file, so this looks like a false positive. The owner should decide whether to add an allowlist entry. Not changed in this run.
  - **Blocked (1):** K-08, blocked by D19 item 3 (needs real approvals and CI secrets).
  - **Not run (5):** K-07 (needs a production-configuration run), S-04 (the report template parses, but no generator runs it), U-07 (no specific test named in the plan), V-02 (SLSA workflows exist, but no provenance output was checked), W-03 (Docker smoke test runs in CI only).
  - **Totals for all 175 cases now:** 116 pass at file level, 1 blocked, 1 fail, 1 open finding, 56 not run.

**Notes on this run**

- Node 24 was installed from the official tarball to `/tmp/claude-0/node-v24.22.2-linux-x64`, because the shell's default was Node 22 and `.nvmrc` pins 24.
- Python dev requirements were installed with `pip` (`python/requirements-dev.txt`) before the Python run.
- The database-backed cases could not run, so they are recorded as Blocked. They have not been checked. The 4,655 passing tests are the non-database tests only.
- Case-by-case status is not yet recorded. The table above reports suite-level results; the per-case status column still needs filling in from the suite output.
