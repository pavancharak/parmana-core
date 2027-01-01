# Parmana product acceptance criteria: the four-stage specification

- **Status:** draft for owner review (Pavan Charak). Not locked until the owner accepts it.
- **Source:** the owner's specification, recorded as written on 1 January 2027.
- **Relation to other documents:** this is the ID-based specification (DEC, AUT, EXE, PRV, SYS). [docs/ACCEPTANCE_CRITERIA.md](../ACCEPTANCE_CRITERIA.md) is the earlier AC-01 to AC-20 version with repository evidence. The gap report, [ACCEPTANCE-GAP-REPORT.md](ACCEPTANCE-GAP-REPORT.md), maps each ID in this specification to that evidence. Where the two differ, this specification governs, and the difference is an owner decision.

## Open questions (not yet decided)

1. **Authority revoked between authorization and execution.** SYS-005 covers subsequent actions. It does not say what happens to an authorization that was granted before revocation and not yet executed.
2. **Evidence retention.** PRV and SYS-003 require evidence to be verifiable. They do not say how long it must be kept.
3. **Authorized-request scenario.** "Agent requests an authorized action: Authorization granted" does not say what evidence must be produced.

## 1. DECLARED: authority definition

The business must be able to explicitly define what an autonomous agent is permitted to do.

| ID      | Acceptance criterion                                                                               |
| ------- | -------------------------------------------------------------------------------------------------- |
| DEC-001 | Every agent must have an explicitly registered authority definition before execution is permitted. |
| DEC-002 | Authority must specify permitted actions and applicable resource boundaries.                       |
| DEC-003 | Authority must define transaction limits and relevant business constraints.                        |
| DEC-004 | Every authority definition must have a unique version.                                             |
| DEC-005 | Changes to authority must be attributable to an authorized business principal.                     |
| DEC-006 | Missing, invalid or unverified authority must result in denial by default.                         |

**Acceptance test:** An agent without a registered authority definition cannot execute a business transaction.

## 2. AUTHORIZED: action authorization

Every proposed action must be independently evaluated before execution.

| ID      | Acceptance criterion                                                                 |
| ------- | ------------------------------------------------------------------------------------ |
| AUT-001 | Every proposed action must be evaluated against the applicable authority definition. |
| AUT-002 | The system must verify agent identity and applicable permissions.                    |
| AUT-003 | The proposed action must be checked against business policies.                       |
| AUT-004 | Transaction amounts and resource boundaries must be validated.                       |
| AUT-005 | An action exceeding declared authority must be rejected.                             |
| AUT-006 | Expired, revoked or invalid authority must not authorize execution.                  |
| AUT-007 | Authorization decisions must be bound to the exact proposed action.                  |
| AUT-008 | Missing or indeterminate authorization must fail closed.                             |

**Acceptance test:** An agent authorized to refund ₹5,000 cannot obtain authorization for a ₹10,000 refund.

## 3. EXECUTED: controlled execution

Only the specifically authorized action must be executed.

| ID      | Acceptance criterion                                                                 |
| ------- | ------------------------------------------------------------------------------------ |
| EXE-001 | Execution must require a valid authorization decision.                               |
| EXE-002 | Execution must be bound to the approved action and its parameters.                   |
| EXE-003 | Changes to the action after authorization must invalidate the authorization.         |
| EXE-004 | Unauthorized execution attempts must be blocked.                                     |
| EXE-005 | Execution must be traceable to its authorization reference.                          |
| EXE-006 | Duplicate execution attempts must be handled according to defined idempotency rules. |
| EXE-007 | Execution outcomes must distinguish success, failure and unknown status.             |
| EXE-008 | Execution evidence must capture the actual outcome reported by the execution system. |

**Acceptance test:** If an agent receives authorization for a ₹3,000 refund, it cannot modify the request to ₹4,000 and reuse the original authorization.

## 4. PROVEN: verifiable evidence

The organization must be able to independently establish what was declared, authorized and executed.

| ID      | Acceptance criterion                                                                   |
| ------- | -------------------------------------------------------------------------------------- |
| PRV-001 | Every authorization decision must generate attributable evidence.                      |
| PRV-002 | Evidence must reference the applicable authority version.                              |
| PRV-003 | Evidence must identify the proposed and authorized action.                             |
| PRV-004 | Evidence must record the execution outcome.                                            |
| PRV-005 | Evidence integrity must be cryptographically verifiable.                               |
| PRV-006 | Evidence must be tamper-evident.                                                       |
| PRV-007 | Evidence must support independent verification without relying solely on the AI agent. |
| PRV-008 | The system must detect missing, altered or invalid evidence.                           |
| PRV-009 | The evidence chain must link declaration, authorization and execution.                 |

**Acceptance test:** An auditor can verify that a refund was authorized under a specific authority version and that the execution outcome matches the approved action.

## 5. CROSS-CUTTING: system integrity

These criteria apply across all four stages.

| ID      | Acceptance criterion                                                                      |
| ------- | ----------------------------------------------------------------------------------------- |
| SYS-001 | The system must fail closed when authorization cannot be established.                     |
| SYS-002 | No execution component may independently bypass the authorization boundary.               |
| SYS-003 | All decisions must be reproducible from retained evidence and applicable policy versions. |
| SYS-004 | Cryptographic verification must detect unauthorized modifications.                        |
| SYS-005 | Authority revocation must prevent subsequent unauthorized actions.                        |
| SYS-006 | The system must preserve traceability across distributed components.                      |
| SYS-007 | The system must distinguish an authorization decision from actual execution success.      |

## 6. End-to-end acceptance scenarios

| Scenario                            | Expected result                                               |
| ----------------------------------- | ------------------------------------------------------------- |
| Agent has no authority              | Execution denied                                              |
| Agent exceeds transaction limit     | Execution denied                                              |
| Agent requests an authorized action | Authorization granted                                         |
| Agent modifies approved parameters  | Authorization invalidated                                     |
| Agent reuses an authorization       | Duplicate execution prevented according to idempotency policy |
| Business revokes agent authority    | Subsequent requests denied                                    |
| Execution system reports failure    | Failure recorded, not falsely reported as success             |
| Evidence is modified                | Verification fails                                            |
| Evidence is missing                 | Proven status cannot be established                           |
| Execution matches authorization     | Evidence verification succeeds                                |

## 7. The five questions

For every consequential action, Parmana must answer:

1. **Authority:** who delegated the authority?
2. **Intent:** what action was actually requested?
3. **Authorization:** why was the action permitted?
4. **Execution:** what did the system actually execute?
5. **Evidence:** can an independent verifier establish that execution respected the authorization?

## 8. Definition of done

An implementation is complete when:

- Authority is explicitly declared.
- Every consequential action is independently authorized.
- Execution is bound to the approved action.
- Unauthorized modifications and bypasses are prevented.
- Evidence is generated and cryptographically verifiable.
- An independent verifier can reconstruct and validate the authorization-to-execution chain.

An authorized API request succeeding is not, on its own, evidence that this is complete.

## 9. Architecture principle

These criteria are a product-level specification, independent of any connector or AI framework. Each integration, such as the Razorpay connector, is one implementation that must pass the same criteria as any future banking, ERP or CRM integration.

**Guarantee:** no autonomous action without declared authority. No execution without authorization. No claim of trusted execution without verifiable evidence.

Source commit for the gap report: `eba9cfe2`.
