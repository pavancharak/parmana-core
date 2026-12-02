# Design: switching refunds from policy v1 to policy v2

Status: draft for review. Nothing in this document is built. Owner: Pavan Charak.
Date: 2026-12-02. Builds on D28 (option 2) and the shadow-mode plan.

## 1. What the decision needs to answer

Refunds currently run on v1. The switch makes a chosen capability (the refund capability) run on v2 instead, behind a flag, while every other capability stays on v1. The switch must keep every safety gate that protects refunds today, or replace it with an equivalent. A gate that is only evidential today must not be promoted into a blocker by accident, and a blocking gate must not be dropped.

## 2. The v1 execution path, as it is today

Read from `packages/runtime/src/RuntimeEngine.ts`, in order:

| Step                      | What it does                                                                                                                                                                                                    | Blocks?                                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Policy load               | `policyRouter.load(transaction.policy.name, transaction.policy.version)`: a v1 policy, by name and version, named in the transaction.                                                                           | Yes, if missing.                                                                                       |
| Policy governance anchor  | `policyGovernanceAnchorResolver.resolve(...)`: finds the most recent v1 `PolicyChangeApprovalRecord` and compares it with the content being evaluated.                                                          | **No.** Its own doc comment says it "never blocks execution" and is "purely for evidentiary purposes." |
| Policy execution verifier | `PolicyExecutionVerifier`: checks that the policy's most recent approval record exists, that its signature verifies, and that the live content matches it. A policy that fails is refused before any rule runs. | **Yes**, when configured. An unconfigured verifier means "not enforced," not "passed."                 |
| Signal binding            | `SignalIntentBinder`: the signals describe the same action as the Intent.                                                                                                                                       | Yes.                                                                                                   |
| Provisional decision      | `policyEngine.evaluate(policy, evaluatedSignals)`: the v1 rules.                                                                                                                                                | Yes. This is the decision.                                                                             |
| Signal state verifier     | Re-derives facts from a real source for an APPROVE, and checks each approval artifact (v1 approval verifier, `TRUSTED_APPROVAL_ISSUERS`). An APPROVE with no verifier configured is turned into a REJECT.       | Yes, when APPROVE.                                                                                     |
| Authorization             | Signs the execution authorization, releases through the gateway.                                                                                                                                                | —                                                                                                      |

Two points matter for the switch:

- The **only blocking policy-identity gate is the policy execution verifier**. The governance anchor is evidence, not a gate, so the switch must not rely on it.
- The **signal state verifier and the approval verifier are keyed to v1 policy objects and v1 approval records**. A v2 approval artifact must pass the same check, or the switch must replace that check for v2.

## 3. What v2 provides, and what it lacks

v2 (`packages/policy/src/v2/`, used through `/v2/decisions` in the API):

- The decision is `policyV2.decision.decide(request, deps)`. Its deps are the approved policy by capability, the register, the source client, a nonce store, the approval checker and the clock.
- A decision returns `APPROVE`, `REJECT` or `REVIEW`, with a refusal code (`POLICY_INVALID`, `NO_APPROVED_POLICY`, `ACTION_NOT_LIVE`, `SOURCE_UNAVAILABLE`, `INVALID` and others) and an evidence record.
- Policy identity is the approved policy version in the v2 register. The approval is a v2 register step (propose, go-live gate, approve), with the policy hash recorded in the evidence record.

What v2 lacks, relative to v1's runtime gates:

- **No runtime gate equivalent to the policy execution verifier.** v2 has the register's approval and the go-live gate, but nothing in the runtime checks them before the decision.
- **No v2 path through the signal-state verifier.** The runtime calls it only with v1 policy objects.
- **Not clear yet whether the v2 approvers are the same as the v1 approvers.** Open point, see section 9.

## 4. Design

### 4.1 Routing

A new setting, `PARMANA_POLICY_V2_SWITCH_CAPABILITIES` (comma-separated), names the capabilities that decide on v2. Default empty, which means nothing switches. A capability not in the set goes through v1, unchanged.

For a switched capability, the transaction must name a v2 policy version (its capability and hash), not a v1 policy name and version. The runtime rejects a switched capability whose transaction names a v1 policy, with a clear refusal, so a stale client cannot run v1 against a switched capability.

### 4.2 Gates for a switched capability

| v1 gate                                     | v2 replacement                                                                                                                                                                                                                                           | Blocking                                          |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Policy load (by name and version)           | Load the approved v2 policy version for the capability from the register. Refuse `NO_APPROVED_POLICY` if none.                                                                                                                                           | Yes                                               |
| Policy governance anchor                    | Record the v2 policy hash in the decision's evidence record (already done by v2). No separate anchor.                                                                                                                                                    | No (evidence only, as today)                      |
| Policy execution verifier                   | **New v2 verifier.** Before any rule is evaluated, check that the approved v2 version's policy hash matches the content being evaluated, and that the register's approval for that version exists and is not revoked. Refuse `POLICY_INVALID` otherwise. | **Yes** (fail closed, as v1 does when configured) |
| Signal binding                              | Unchanged: the v2 decision's binding checks (`boundSignals` must equal the Intent).                                                                                                                                                                      | Yes                                               |
| Provisional decision                        | `policyV2.decision.decide(...)`, mapped as in 4.3.                                                                                                                                                                                                       | Yes                                               |
| Signal state verifier and approval verifier | v2 approvals are checked by `policyV2.approvals.approvalChecker` (verify the artifact, its approver key, its scope, expiry and single use). The v1 verifier is not run for a switched capability.                                                        | Yes, for approvals                                |
| Authorization and release                   | Unchanged. The gateway releases only an APPROVE, as today.                                                                                                                                                                                               | —                                                 |

### 4.3 Mapping v2 outcomes

| v2 outcome                                                                                                            | Runtime outcome                                                                              | Reason shown to the caller                                                    |
| --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `APPROVE`                                                                                                             | APPROVE, authorization signed                                                                | The v2 reason                                                                 |
| `REJECT`                                                                                                              | REJECT, no authorization                                                                     | The v2 reason and refusal code                                                |
| `REVIEW`                                                                                                              | **REJECT**, with refusal `REVIEW_REQUIRED` and a review record opened in the v2 review queue | "A person must review this refund." Recommended: REVIEW never releases money. |
| any refusal before rules (`SOURCE_UNAVAILABLE`, `POLICY_INVALID`, `NO_APPROVED_POLICY`, `ACTION_NOT_LIVE`, `INVALID`) | REJECT                                                                                       | The v2 refusal code                                                           |

A v2 `REVIEW` is refused at execution in this design. A person reviews it through the review queue and, if they approve, a new request with a signed approval is needed. Turning a review into an automatic release is out of scope.

### 4.4 Evidence

Every switched decision writes a v2 evidence record (as `/v2/decisions` does today) and a runtime trust record (as v1 does today), both with the same request digest. The trust record stores the v2 outcome. Replay for a switched decision uses the v2 replay path (`/v2/evidence`).

### 4.5 Failure behaviour

Fail closed. If the v2 decision cannot be made (store down, register unreadable, source unreachable), the switched capability refuses. It never falls back to v1 for the same request, because a fallback would let v1 approve something v2 has not checked.

## 5. What is not changed

- Every capability not in the switch set runs exactly as today.
- v1 stays in the code until step 3 of the plan (removal), so rollback is one setting away.
- The gateway, the signed authorization format and the trust record format are unchanged.

## 6. Shadow mode, and why it comes first

Before the switch takes effect, the switched capability's requests are decided by both v1 and v2, and the two outcomes are logged side by side. Nothing v2 decides takes effect. The shadow path must not consume approvals, must not write evidence or review records, and must not notify anyone.

Shadow mode is a separate small change. It needs the runtime seam described in 4.6, which is the same seam the switch uses.

## 7. The runtime seam

Both shadow mode and the switch need the same seam: the point after the transaction is loaded, where the runtime asks "what is the decision, and under which policy identity?" Today that point is hard-wired to v1. The change is to make it a small interface, `PolicyDecider`, with two implementations: the v1 path (unchanged) and the v2 path. A capability's entry in the switch set picks the implementation. Shadow mode runs the other one and only logs.

## 8. Tests required before the switch is enabled

- v2 REJECT, REVIEW and APPROVE each produce the mapped runtime outcome; REVIEW never releases.
- A switched capability with a v1 policy in the transaction is refused.
- A switched capability with no approved v2 version is refused `NO_APPROVED_POLICY`.
- A v2 policy whose content hash does not match the approved version is refused by the new verifier before any rule runs.
- A v2 approval that is replayed is refused (single use).
- The source being down refuses with `SOURCE_UNAVAILABLE`, and does not fall back to v1.
- Shadow mode: no approval consumed, no evidence or review written, no notification sent, and the v1 result unchanged.
- Non-switched capabilities: the existing test suite passes unchanged.

## 9. Open points for the owner

1. **Approvers.** Are the v2 approvers (register, `approverKeys`) the same people and keys as the v1 approvers (`TRUSTED_APPROVAL_ISSUERS`)? If not, a refund approved under v1 may not be valid under v2. Recommendation: the same set, managed once.
2. **Approval artifact format.** Does a v2 approval use the same signed artifact as v1, or a different one? The current code suggests the v2 checker verifies the same artifact type, but this needs confirming in code before the switch.
3. **REVIEW for refunds.** Confirm that REVIEW is refused at execution, not released.
4. **New verifier.** Confirm that the v2 execution verifier should fail closed on any unconfigured or unreadable state, as the v1 verifier does when configured.
5. **Scope.** Confirm the switch set is only the refund capability at first.

## 10. Plan, in order

1. Owner review of this document (sections 9 items 1 to 5).
2. Build the `PolicyDecider` seam, with v1 as the only implementation. Behaviour unchanged. Tests pass.
3. Build shadow mode on the seam. Run it for the refund capability in a test environment, with synthetic requests.
4. Build the v2 decider, the v2 execution verifier, and the mapping in 4.3. Tests from section 8.
5. Enable the switch in a test environment, then decide production with the owner.
6. Remove v1 in a separate change, after step 5 is accepted.
