# Joint Technical Pilot Proposal

## Laya × Parmana Systems

### Probabilistic Decision Intelligence Meets Deterministic Execution Authority

**Pilot theme:** Laya proposes. Parmana authorizes. Execution is verifiable.

**From:** Parmana Systems\
**Technical contact:** Pavan Charak\
**Repository:** [github.com/pavancharak/parmana-core](https://github.com/pavancharak/parmana-core)\
**To:** Nandakishor M / Laya Team\
**Status:** Draft for technical discussion\
**Commitment:** Non-binding. No partnership, integration or commercial commitment has been agreed.

---

## 1. Executive Summary

As AI agents move from generating recommendations to performing business operations, enterprises need to distinguish between a system that can make a decision and a system that has the authority to execute it.

We propose a small joint technical pilot between Laya and Parmana Systems to demonstrate how specialised decision models can work alongside deterministic authorization infrastructure.

The proposed division of responsibility is straightforward:

- **Laya** evaluates incoming requests and proposes an appropriate action or classification.
- **Parmana** independently evaluates the proposed action against a human-approved, versioned authorization policy.
- **The execution layer** permits only actions that have received valid authorization, and only with the exact parameters that were authorized.
- **Parmana** generates cryptographically signed evidence of the authorization and execution outcome.

Laya's predictions, confidence scores and learning mechanisms will never independently grant execution authority or modify Parmana's governing policies.

The objective is to demonstrate that probabilistic intelligence and deterministic authority can coexist without compromising the integrity of business execution.

## 2. Why This Collaboration Matters

Most AI architectures focus on improving the intelligence of models.

However, when an AI agent interacts with business systems, a correct prediction does not automatically mean that the proposed action is permitted.

Consider a simple example:

An AI agent receives a request to issue a customer refund of ₹25,000.

A decision model may classify the request as legitimate and return a high confidence score.

But several independent questions remain:

- Does the agent have delegated authority to initiate refunds?
- Is the requested amount within its approved limit?
- Does the applicable business policy permit this transaction?
- Has the authorization been issued for these exact transaction parameters?
- Can the organization subsequently prove what was authorized and executed?

A model's confidence is not business authorization.

This creates an architectural opportunity: use specialised models for intelligent evaluation while keeping business authority within an independently enforced, deterministic control layer.

## 3. Proposed Division of Responsibilities

### 3.1 Laya: Decision Intelligence Layer

Laya will act as the proposal and evaluation component.

Its responsibilities may include:

- Classifying incoming requests.
- Evaluating request characteristics.
- Recommending an action or routing outcome.
- Returning a confidence score.
- Identifying requests requiring human review.
- Improving proposal quality through an appropriate learning or feedback mechanism.

Each proposal should contain sufficient metadata to identify how it was generated.

Laya's output is advisory. It does not grant, modify or override execution authority.

### 3.2 Parmana: Authorization and Execution Integrity Layer

Parmana will independently evaluate every proposed action against the applicable authorization policy.

Its responsibilities include:

- Validating the requesting agent and its delegated authority.
- Evaluating action types and parameters against approved policies.
- Enforcing transaction limits and other business constraints.
- Rejecting unauthorized or invalid requests.
- Requiring human approval where policy demands it.
- Binding authorization to the exact action being approved.
- Generating cryptographically signed evidence.
- Supporting independent verification and decision replay.

Parmana remains authoritative regardless of the confidence or recommendation returned by Laya.

### 3.3 Separation of Authority

The following invariant will govern the pilot:

**A model may recommend an action, but only Parmana's approved authorization policy can permit its execution.**

Laya's learning process must not change Parmana's policies, delegated authority or authorization boundaries.

## 4. Proposed Technical Architecture

The proposed integration will follow this sequence:

**Step 1: Request initiation**

An AI agent submits a structured business request.

**Step 2: Model evaluation**

Laya evaluates the request and returns a proposed category or action, confidence score and model version.

**Step 3: Structured proposal**

The proposal is converted into a structured action request containing:

- Request identifier
- Agent identifier
- Proposed action
- Action parameters
- Confidence score
- Laya model identifier and version
- Relevant request context

**Step 4: Independent authorization**

Parmana evaluates the structured request against the applicable versioned policy.

The authorization process does not rely on Laya's confidence as evidence of permission.

**Step 5: Policy outcome and signed authorization**

Parmana's deterministic policy evaluation returns `APPROVE` or `REJECT`. A policy outcome does not by itself permit execution. Execution proceeds only when Parmana issues a signed authorization for the exact action and parameters.

Where policy requires human sign-off, an `APPROVE` result is routed to Parmana's review queue, and no authorization is issued until a reviewer decides. Low-confidence proposals may also be routed for human review according to the agreed workflow.

**Step 6: Controlled execution and parameter binding**

Only an authorized action proceeds to the execution layer.

Before execution, the execution gateway recomputes a canonical hash over the business transaction identifier, the action, the target and the parameters, and compares it with the `businessTransactionHash` signed into the authorization. If the hash does not match, the request is rejected and the mismatch is recorded, naming both the expected and actual hashes. Nothing executes.

This means a parameter changed after authorization, such as a modified refund amount, cannot be executed under the original approval. The binding covers those four fields; internal trust-chain fields are not part of the executed content.

If Parmana cannot be reached, or any check cannot be completed, the gateway fails closed: the action does not execute.

**Step 7: Evidence generation**

Parmana generates a signed evidence record containing the request, the policy version, the authorization outcome and the execution result. Recording the Laya proposal and its model identifier and version is a field to add during integration: Parmana does not record Laya's model metadata today.

**Step 8: Feedback**

Where applicable, human corrections and labelled outcomes may be used to improve Laya's future proposals.

This feedback process remains completely separate from Parmana's policy authority.

**Fallback when Laya cannot propose**

The pilot must not depend on Laya being available. The following rules apply:

- If Laya times out, errors, returns an unparseable proposal, or returns a proposal missing a required field, the request is **not** executed. It is routed to a human review queue with the original request attached.
- A proposal below the agreed confidence threshold is routed to human review, as in Step 5.
- If Parmana cannot complete a check, the request does not execute (fail closed, as in Step 6).
- Laya's output can never substitute for a missing Parmana authorization. Doing nothing, or asking a human, is the default.

## 5. Proposed Pilot Scope

We recommend beginning with one bounded, low-risk workflow.

Potential candidates:

1. Support-ticket classification and routing.
2. Refund request classification and escalation.
3. Identification of requests exceeding predefined business thresholds.

**Recommended first experiment:** Support-ticket classification and routing.

This provides a controlled environment to test the interaction between decision intelligence, authorization and evidence generation without introducing financial or irreversible actions.

### Pilot environment

- Test environment only.
- No production traffic.
- No irreversible business actions.
- Synthetic or appropriately anonymised historical data.
- One agreed workflow.
- Defined authorization policies.
- Jointly agreed evaluation dataset.

## 6. Security and Integrity Requirements

The pilot should explicitly test the separation between model recommendations and execution authority.

Proposed scenarios include:

- High-confidence recommendations outside approved policy.
- Low-confidence recommendations.
- Missing or malformed parameters.
- Requests with modified parameters after authorization, including a changed amount.
- Replayed requests.
- Model-version changes.
- Requests exceeding delegated limits.
- Requests requiring human approval.

The integration should preserve the following invariants:

1. Model confidence cannot override authorization policy.
2. Model updates cannot independently modify policy.
3. Unauthorized requests cannot reach the protected execution operation.
4. Authorization must be bound to the exact action, target and parameters, checked by hash before execution, and any mismatch must be rejected.
5. Evidence must be independently verifiable.
6. Policy and model versions must be identifiable for each decision.

**Current status of the Parmana side.** At the tree this draft was written against (`258793d`), Parmana's unit tests pass (132 files, 1,521 tests), and its integration tests pass against a local database (93 files, 507 tests, one expected fail). The tests that cover the integration points described here are the parameter-binding and authorization tests, which are part of the same unit and integration runs. The Laya side has not been tested.

## 7. Success Criteria

The teams should agree on measurable acceptance criteria before the experiment begins.

| Evaluation area         | Proposed success criterion                                                |
| ----------------------- | ------------------------------------------------------------------------- |
| Authorization integrity | 100% rejection of out-of-policy proposals in the defined test suite       |
| Evidence integrity      | Every decision has independently verifiable evidence                      |
| Policy isolation        | No model-driven policy modifications                                      |
| Action integrity        | Modified or replayed unauthorized requests are rejected by the hash check |
| Decision quality        | Proposal accuracy measured against labelled data                          |
| Human escalation        | Escalation rate measured and evaluated                                    |
| Performance             | Added latency measured against an agreed budget                           |
| Reproducibility         | Relevant model and policy versions preserved for replay                   |

The security criteria apply to the agreed test scenarios and are not claims of universal security.

## 8. Interface and Integration Requirements

The teams will jointly define three interfaces.

### A. Laya Proposal Interface

Proposed fields:

- `request_id`
- `action`
- `parameters`
- `confidence`
- `model_id`
- `model_version`

### B. Parmana Policy Interface

Defines:

- Permitted actions.
- Delegated authority.
- Action-specific constraints.
- Transaction or operational limits.
- Human approval requirements.
- Policy version and validity.

### C. Evidence Interface

The evidence record should capture:

- Original request reference.
- Laya proposal and model version.
- Authorization policy version.
- Authorization outcome.
- Relevant action parameters or their canonical digest.
- Execution result.
- Cryptographic signature and verification information.

Exact schemas and transport mechanisms will be agreed during technical discovery.

## 9. Proposed Collaboration Responsibilities

**Laya Team**

- Explain the current model architecture and supported interfaces.
- Confirm available model metadata and versioning.
- Provide an appropriate test interface.
- Support proposal evaluation and model performance measurement.
- Participate in integration and technical review.

**Parmana Systems**

- Provide the authorization and evidence integration.
- Define the proposed policy enforcement interface.
- Implement the independent authorization checks, including the pre-execution parameter hash check.
- Support signed evidence generation and offline signature verification. Offline verification proves that Parmana signed a decision. It does not re-run the policy, so it does not show that the decision was correct.
- Develop integration tests and adversarial test scenarios.

**Joint Responsibilities**

- Select the pilot workflow.
- Agree on the dataset and evaluation methodology.
- Define acceptance criteria.
- Review technical findings.
- Decide whether a subsequent phase is justified.

## 10. Proposed Execution Plan

| Phase | Activity            | Owner (proposed)                                                         | Target date (proposed) | Deliverable                                           |
| ----- | ------------------- | ------------------------------------------------------------------------ | ---------------------- | ----------------------------------------------------- |
| 1     | Technical discovery | Parmana (Pavan Charak); Laya tech lead, to confirm                       | 2027-01-31             | Agreed architecture and interfaces                    |
| 2     | Workflow selection  | Joint; Parmana drafts, Laya confirms                                     | 2027-02-14             | Bounded pilot specification                           |
| 3     | Integration         | Parmana (authorization and evidence); Laya (proposal interface)          | 2027-03-31             | Working Laya–Parmana test integration                 |
| 4     | Evaluation          | Parmana (security and integrity tests); Laya (accuracy on labelled data) | 2027-04-30             | Functional, security and performance results          |
| 5     | Review              | Joint                                                                    | 2027-05-15             | Joint technical findings and next-step recommendation |

Owners and dates are proposals for discussion, not commitments. Each owner is a named person on the relevant team, confirmed during technical discovery (Phase 1). If discovery shows that Laya's interfaces need a change, the dates for Phases 2 to 5 move by the same amount, and the teams agree the new dates in writing.

## 11. Out of Scope

The initial pilot will not include:

- Laya making final authorization decisions.
- AI-driven changes to Parmana policies.
- Production transaction processing.
- Irreversible financial operations.
- Replacement of existing IAM or enterprise access management systems.
- Claims of universal model accuracy or universal security.
- Commercial exclusivity or a formal partnership commitment.

## 12. Open Questions for Technical Discussion

We would welcome the Laya team's perspective on the following:

1. Which bounded workflow would provide the most meaningful first experiment?
2. Does Laya currently expose a programmatic interface for structured proposals?
3. Can the output include model identity, version and confidence metadata?
4. Is there an existing labelled dataset suitable for evaluation?
5. Can the current Laya release support this experiment without modification?
6. Who would be the technical point of contact on each side?
7. What would be a practical timeline for a joint proof of concept?

## 13. Expected Outcome

The desired outcome is a working technical demonstration of two independent capabilities operating together:

**Decision intelligence that evaluates and proposes.**

**Deterministic authorization that controls and proves execution.**

The pilot should establish whether this separation delivers measurable benefits in decision quality, execution integrity, auditability and operational performance.

If successful, the architecture could provide a reusable integration pattern for AI agents operating across enterprise applications, financial workflows and other systems where delegated authority matters.

## 14. Closing

We believe the next stage of autonomous systems requires more than increasingly capable models.

It requires a clear separation between what an AI system recommends and what a business has actually authorized it to do.

Laya and Parmana approach different parts of this challenge.

We would welcome an opportunity to explore this architecture together through a small, measurable and technically transparent experiment.

**Laya proposes. Parmana authorizes. Every execution is accountable.**

---

**Pavan Charak**\
Founder, Parmana Systems\
[GitHub: parmana-core](https://github.com/pavancharak/parmana-core)

_Draft for technical discussion. Subject to mutual agreement, technical validation and approval by both teams._
