# Assurance decisions

**Status:** Decisions recorded 14 November 2026. Owner: Pavan Charak.
**Source:** [ASSURANCE_TESTING_PLAN.md](ASSURANCE_TESTING_PLAN.md) Section 9 (decisions 1 to 4) and Section 11.4 and 11.6. Standard: [ASSURANCE_TESTING_STANDARD.md](ASSURANCE_TESTING_STANDARD.md).

Under `CLAUDE.md`, changes to the plan's score policy, exit criteria and acceptance principles need the owner's decision. The decisions below were recorded from the owner's agreement with the recommendations in this session.

---

## D1. Adopt the Assurance Testing Standard (plan decision 9.1)

**Question:** Should `docs/ASSURANCE_TESTING_STANDARD.md` (PARMANA-ATS-001) become the repository standard?

**Recommendation:** Adopt it once D2 is decided and the candidate package mappings in its Section 3 are confirmed.

**Owner decision:** **Adopt.** D2 is decided. The candidate package mappings in Section 3 are not yet confirmed and remain open items.
**Notes:** The standard's status is updated to adopted. Its Appendix A open items still apply.

---

## D2. Which invariant list governs (plan Section 7 vs standard Section 2)

**Question:** Which list is the authoritative set of acceptance principles: the eight principles in plan Section 7, or ATS-001 to ATS-012 in the standard?

**Recommendation:** ATS-001 to ATS-012 governs. Map the plan's eight principles onto it, and add the four missing principles (trust, revocation, evidence, supply chain) to plan Section 7 by reference.

| Plan principle               | ATS ID  |
| ---------------------------- | ------- |
| Determinism                  | ATS-001 |
| Authorization                | ATS-002 |
| Integrity                    | ATS-003 |
| Verification                 | ATS-004 |
| Isolation                    | ATS-006 |
| Concurrency                  | ATS-008 |
| Fail-closed                  | ATS-009 |
| Reproducibility              | ATS-011 |
| _(not in plan)_ Trust        | ATS-005 |
| _(not in plan)_ Revocation   | ATS-007 |
| _(not in plan)_ Evidence     | ATS-010 |
| _(not in plan)_ Supply chain | ATS-012 |

**Owner decision:** **ATS list governs.**
**Notes:** Plan Section 7 now carries the mapping and the four added principles.

---

## D3. Scope of added categories (plan Section 11.4)

**Question:** Which of the proposed additions should enter the plan?

**Recommendation:**

- **Integration testing:** add now, as a category of its own.
- **End-to-end testing:** keep narrow. One test of the payment workflow, not a broad category.
- **Credential scope and tenant isolation** (ATS-006, ATS-007): add to the Phase 2 matrix.
- **Fail-closed partial execution** (ATS-009): add to the Phase 2 fail-closed matrix.
- **Concurrency: revocation and policy change during execution** (ATS-007, ATS-008): add to Phase 4.
- **Supply chain:** keep as a Phase 5 release gate. ATS-012 already covers it, so it needs no separate category.
- **Timing:** start none of these before Phase 2 is underway.

**Owner decision:** **Accept the recommendation.**

| Item                                   | Decision             |
| -------------------------------------- | -------------------- |
| Integration testing                    | Add now              |
| End-to-end (one payment test)          | Add now, as one test |
| Credential scope, tenant isolation     | Add in Phase 2       |
| Fail-closed partial execution          | Add in Phase 2       |
| Concurrency: revocation, policy change | Add in Phase 4       |
| Supply chain as release gate           | Add in Phase 5       |

**Notes:** Nothing starts before Phase 2 is underway.

---

## D4. Plain-language authority specification and paired tests (plan Section 11.6)

**Question (a):** Should a one-page plain-language specification of the authority invariant be written before any formal tool is considered?

**Recommendation (a):** Yes. The standard already depends on terms ("authorized", "approved action matches") that need definitions.

**Question (b):** Should every deny case in the authorization-boundary suites have a paired allow case on the same execution path?

**Recommendation (b):** Yes, for authorization-boundary suites only, not every test in the repository. This prevents a system that always denies from passing.

**Owner decision (a):** **Yes.**
**Owner decision (b):** **Yes, boundary suites only.**
**Notes:**

---

## D5. Formal-proof effort (plan Section 11.6)

**Question:** Is a formal-proof effort, such as machine-checked proofs in Lean, in scope?

**Recommendation:** Not now. Revisit after Phase 2, once the D4 specification exists. If it goes ahead, limit it to the payment workflow, and name an owner and a budget. The DeepMind reference project needs multi-hour builds, 15 to 34 GiB of RAM and Linux-only tooling, and its results are scoped to one binary with hooked cryptographic primitives.

**Owner decision:** **Revisit after Phase 2.** Not in scope now.
**Owner and budget, if in scope:** Not applicable now.

---

## Record

| Decision | Owner decision                        | Date       | Recorded by                              |
| -------- | ------------------------------------- | ---------- | ---------------------------------------- |
| D1       | Adopt (candidate mappings still open) | 2026-11-14 | Recorded in session at owner's direction |
| D2       | ATS list governs                      | 2026-11-14 | Recorded in session at owner's direction |
| D3       | Accept recommendation                 | 2026-11-14 | Recorded in session at owner's direction |
| D4       | (a) Yes; (b) yes, boundary suites     | 2026-11-14 | Recorded in session at owner's direction |
| D5       | Revisit after Phase 2                 | 2026-11-14 | Recorded in session at owner's direction |

---

## D7. Execution receipt in scope (plan Section 12.3, item 3)

**Question:** Should Parmana add an execution receipt that binds the executed action hash to the authorization?

**Recommendation:** Yes, as a product change on its own branch. It closes the record-level correspondence gap. It needs its own review, because it changes what the system outputs.

**Owner decision:** **In scope.** Build on its own branch, with a versioned format and verifier checks.
**Notes:** Premise revised on 14 November 2026: a signed receipt already exists, so the design now extends the existing signed records. Owner to confirm before code.

---

## D8. Definition of the frozen cryptographic core (plan Section 12.3, item 2)

**Question:** Which files form the "frozen" cryptographic integrity core, and what changes are allowed to them?

**Recommendation:** Define it in writing before relying on the rule. The definition should list the files and the change process. No file should be frozen until it is listed.

**Owner decision:** **Define as proposed.** Confirmed 14 November 2026 with the draft list in docs/assurance/COVERAGE_REGISTER.md, section 3.
**Notes:**

---

---

## D9. Reject non-canonical signature encodings (14 November 2026)

**Question:** Should signature verification reject any base64 string that is not the canonical encoding of the signature bytes?

**Finding:** Changing the final base64 character of an Ed25519 signature still verifies. The signature bytes are unchanged, so this is not a forgery. The verifier accepts more than one encoding of one signature.

**Recommendation:** Reject non-canonical encodings: decode the signature, re-encode it, and compare with the input. This is a small change, but it is in the verifier, so it needs review. Check first whether any stored record or receipt hashes the signature string, since such a change would alter those hashes.

**Owner decision:** **Reject non-canonical encodings.** Implemented in `035e1697`.
**Notes:**

## Record

| Decision | Owner decision                                                                                | Date       | Recorded by                                  |
| -------- | --------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------- |
| D7       | In scope                                                                                      | 2026-11-14 | Recorded in session at owner's direction     |
| D8       | Define as proposed                                                                            | 2026-11-14 | Recorded in session at owner's direction     |
| D9       | Reject non-canonical encodings                                                                | 2026-11-14 | Recorded in session at owner's direction     |
| D10      | Pending                                                                                       |            |                                              |
| D11      | Pending                                                                                       |            |                                              |
| D12      | Pending                                                                                       |            |                                              |
| D13      | Adopted: permanent direction                                                                  | 2026-11-14 | Recorded in session at owner's direction     |
| D14      | Adopted: razorpay:refund policy version                                                       | 2026-11-14 | Owner confirmed version 1.3.0                |
| D23      | Adopted: G-77 change; points 1 to 3 resolved by D27                                           | 2026-11-19 | Recorded in session at owner's direction     |
| D24      | Decided: v3 only, v2 discarded (implementation pending review)                                | 2026-11-21 | Section D24 below                            |
| D27      | Adopted: new policy, neutral name now (no window), no tier 1                                  | 2026-11-19 | Owner approved all three                     |
| D28      | Decided: `hashAlgorithm` in the v3 record, v2 removed                                         | 2026-12-03 | Section D28 below                            |
| D29      | Decided in part: signature envelope for authorizations, step-up, approvals and source answers | 2026-12-10 | Section D29 below                            |
| D30      | Decided: key validity windows, signed trust file (implemented)                                | 2026-12-03 | Section D30 below                            |
| D31      | Adopted: v2 only, no tier 1 for refunds; tier 1 per action in the register, by maker-checker  | 2026-12-02 | Owner approved (Pavan Charak); see the entry |
| D37      | Decided in part: verifier policy; phase 1 is hybrid from the first record                     | 2026-12-11 | Section D37 below                            |

---

## D10 to D12. Open items after the connector and reconciliation work (plan: docs/assurance/OPEN_ITEMS_DESIGN.md)

**D10, vendor adapter hash.** Choose how the in-repository vendor adapters are covered. Recommended: a declared mapping per adapter (option A). External connectors later (option B). Owner decision: _[ ] A [ ] B [ ] C (accept the gap) [ ] Other_

**D11, ledger connection.** Choose how reconciliation reads the stored ledger. Recommended: a scheduled job (option A), with the window set from measured write latency, and listing methods added to the outcome and trust-record stores. Owner decision: _[ ] A [ ] B [ ] C [ ] Other_. Window: _____. Listing methods may be added: _[ ] yes [ ] no_

**D12, authority version (AM-04).** Choose how re-issued authority is handled. Recommended: immutable grant identifiers (option B), if the registry can enforce them. Owner decision: _[ ] A (version field) [ ] B (immutable IDs) [ ] C (leave as is)_. Registry can enforce immutable IDs: _[ ] yes [ ] no_

**Long-term recommendation (not a decision):** A now, and B for external connectors later (D10). A now, with an external anchor (C) as the target, because only an anchor lets an outside party detect removal (D11). B, enforced by a database constraint (D12). Details: docs/assurance/OPEN_ITEMS_DESIGN.md.

---

## D13. Permanent direction for Parmana assurance (14 November 2026)

**Question:** Should the long-term direction in [assurance/PERMANENT_DIRECTION.md](assurance/PERMANENT_DIRECTION.md) be adopted as the standing reference?

**Recommendation:** Adopt it. It covers: claims limited to the coverage register; the frozen-core list written down; one source of truth per fact; independent review of the verifier; small pull requests.

**Owner decision:** **Agreed.** Adopted as the standing direction. Coverage claims follow [assurance/COVERAGE_REGISTER.md](assurance/COVERAGE_REGISTER.md). The frozen-core list in that register still needs confirmation under D8.

---

## D14. Policy version for razorpay:refund (14 November 2026)

- **Reference:** D14
- **Source:** docs/assurance/POLICY_BINDING_RAZORPAY.md, section 3
- **Date recorded:** 2026-11-14
- **Owner:** Pavan Charak

**Question:** Which version of `customer-refund` does `razorpay:refund` bind to?

**Options considered:** the latest version in the repository (1.3.0), or another version named by the owner.

**Recommendation:** 1.3.0, the latest in the repository.

**Owner decision:** **Policy is correct.** Version 1.3.0 is confirmed. Owner also stated that there is no live traffic for `razorpay:refund`, so no live caller can be refused by the binding. Correction: an earlier draft of this entry said live traffic already uses 1.3.0. That was a misreading of the owner's words and is withdrawn.

**Effect on the documents**

| Document                                  | Change                                               |
| ----------------------------------------- | ---------------------------------------------------- |
| docs/assurance/OPEN_ITEMS.md              | P-5 closed for the version. Caller check still open. |
| docs/assurance/POLICY_BINDING_RAZORPAY.md | Status and section 3 updated to show the decision.   |

---

## D15. Drop the razorpay:refund policy binding (14 November 2026)

- **Reference:** D15
- **Source:** docs/assurance/POLICY_BINDING_RAZORPAY.md, section 2
- **Date recorded:** 2026-11-14
- **Owner:** Pavan Charak

**Question:** The binding `razorpay:refund` to `customer-refund` 1.3.0 (D14) conflicts with the G-77 classification assertion, which requires every bound capability to be a read. How should this be resolved?

**Options considered:**

1. Relax the G-77 classification assertion, so bound writes are checked by the per-capability test.
2. Keep the strict assertion, and drop the binding.

**Owner decision:** Option 2. Keep the strict G-77 assertion and drop the binding.

**Effect on the documents**

| Document                                  | Change                                                             |
| ----------------------------------------- | ------------------------------------------------------------------ |
| docs/assurance/POLICY_BINDING_RAZORPAY.md | Rewritten: gap stays open; binding dropped; revert state recorded. |
| docs/assurance/OPEN_ITEMS.md              | P-5 closed as superseded by D15. Razorpay binding row: gap open.   |
| docs/ASSURANCE_RESULTS.md                 | Dated entry for the revert and the checks run after it.            |

---

## D16. Capability naming (14 November 2026)

- **Reference:** D16
- **Source:** docs/assurance/POLICY_BINDING_RAZORPAY.md, sections 9 and 11
- **Date recorded:** 2026-11-14
- **Owner:** Pavan Charak

**Question:** Should capability names follow the connector, policy and version format the owner described, or keep `namespace:verb`?

**Options considered:** 1. Change the format to connector, policy and version. 2. Keep `namespace:verb` and record the combination as a label.

**Owner decision:** Option 1.

**Format chosen (14 November 2026):** option A, `razorpay_customer-refund_1-3-0`. Not implemented. It embeds `customer-refund` 1.3.0, which rejects every refund; settle the policy first (POLICY_BINDING_RAZORPAY.md, section 12).

**Effect on the documents:** POLICY_BINDING_RAZORPAY.md, section 11. OPEN_ITEMS.md: a row for the format.

---

## D17. The request defines the policy version (14 November 2026)

- **Reference:** D17
- **Source:** docs/assurance/POLICY_BINDING_RAZORPAY.md, section 13
- **Date recorded:** 2026-11-14
- **Owner:** Pavan Charak

**Question:** Does the policy version come from the request, or from governance records (G-66)?

**Options considered:** 1. The request defines the version. 2. The governance record defines the version.

**Owner decision:** Option 1. The request must define the policy version.

**Effect:** callers declare the version. A new approved version needs callers to change their declared version. The governance version source is not used for this capability.

---

## D18. No fallback to the canonical table version (14 November 2026)

- **Reference:** D18
- **Source:** docs/assurance/POLICY_BINDING_RAZORPAY.md, section 15
- **Date recorded:** 2026-11-14
- **Owner:** Pavan Charak

**Question:** When governance is relaxed (test and development), should the version in the canonical table be used as a fallback?

**Owner decision:** No fallback. The version in effect comes from governance records only.

**Effect:** a bound capability with no governance record is refused. Code and test changes are not made yet; their scope is listed in section 15.

---

## D19. Execution-time governance follows the same rule (14 November 2026)

- **Reference:** D19
- **Source:** docs/assurance/POLICY_BINDING_RAZORPAY.md, section 17
- **Date recorded:** 2026-11-14
- **Owner:** Pavan Charak

**Question:** Should the execution-time governance check (`createPolicyExecutionVerifier`) be relaxed by environment, as it is now, or follow the same rule as version selection?

**Owner decision:** Yes, the same rule. No relaxation by environment.

**Effect:** not implemented. The unit test suite, `vitest.setup.ts` and 27 files that reference the opt-in flag would need changing, with test fixtures that seed approval records.

## D21. Signals are required at declare (15 November 2026)

- **Reference:** D21
- **Source:** docs/DECLARE_STAGE.md, section 4; schemas/requests/transaction-create-request.schema.json (already lists `signals` as required)
- **Date recorded:** 2026-11-15
- **Owner:** Pavan Charak

**Question:** The request type marks `signals` as required, but the runtime accepted a request without it and treated the absent value as `{}`. Should declare refuse a request that has no `signals` object?

**Options considered:**

1. Require it. Declare refuses a request without a `signals` object with 400.
2. Make it optional in the type, and document that an absent value means no signals.

**Recommendation:** Option 1. A missing value should fail at the point the request is made, not become `{}` silently and surface later only if a policy reads a fact. The published request schema already lists `signals` as required.

**Owner decision:** Require it.

**Effect:** `BusinessTransactionValidator` refuses a transaction whose `signals` is missing, null or not an object, with 400 (`signals is required and must be an object.`). The SDKs already require the field. Callers that omit it will now receive 400.

**Not changed by this decision:** whether an absent _fact_ that a policy reads is refused at evaluation (it still is, per `signalTypes.ts`); the type check of present signals (D-level change in `BusinessTransactionService.accept`, on branch `claude/declare-signal-schema`).

## D22. Authorize is a stage of its own (15 November 2026)

- **Reference:** D22
- **Source:** finalflowparmana `02-authorize/OPEN.md`; the code at `parmana-core` `509a47e5`: `RuntimeEngine.decide` and `RuntimeEngine.execute`; `ExecutionGateway` checks at release
- **Date recorded:** 2026-11-15
- **Owner:** Pavan Charak

**Question:** Is Authorize a stage of its own, or part of Execute?

**Options considered:**

1. Keep Authorize as its own stage. The decision is made and recorded before anything is signed; the signed execution authorization is the handoff to Execute.
2. Treat Authorize as part of Execute, and describe one stage that decides, signs and releases.

**Recommendation:** Option 1. The code already separates them: `decide` makes and records the decision, and `execute` signs only after the approve gate passes. The gateway checks the signed authorization again at release, independently. The approval verifier runs at both `authorize` and `release`, and the stage it runs at decides when an approval nonce is consumed. From the caller's side, `POST /transactions` runs both in one request, so the separation is internal to the runtime and does not change the API.

**Owner decision:** Keep Authorize as its own stage. The handoff from Authorize to Execute is the signed execution authorization.

**Effect on the documents:** the finalflowparmana `02-authorize` documents describe Authorize as a stage of its own, with the signed authorization named as the handoff. The open point is closed.

**Not changed by this decision:** the API, the runtime's code, and the gateway's checks. No code changes.

---

## D23. Permanent fix for the razorpay:refund binding gap (19 November 2026)

- **Reference:** D23
- **Source:** docs/guides/policy-writing.md (sections 4 and 7); the superseded drafts were removed in the same change
- **Date recorded:** 2026-11-19
- **Owner:** Pavan Charak

**Question:** How should the G-77 guard and the `razorpay:refund` binding be resolved now that D15 dropped the binding?

**Owner decision, part 1 (adopted):** change the G-77 guard so it classifies every bound capability as a read or a write, and checks every bound capability (read or write) by the trusted-fact property: each approve rule must require a fact the caller cannot declare. The first assertion no longer blocks writes.

**Done:** `claude/capability-binding-fix`, commit e24ee1f0. The guard tests pass (29 tests across the guard and the capability registry). No binding has been added. The canonical table is still empty.

**Not decided (owner, required before any binding):**

1. **Target policy.** D14 named `customer-refund` 1.3.0. That policy has no approve rule and rejects every refund by design (`policies/customer-refund/1.3.0/policy.json`). Binding `razorpay:refund` to it would refuse every refund. An earlier note in this record said its approve rules check a trusted fact; that was wrong, and it is corrected here. The target must be chosen again. The design for a new draft is in `docs/guides/policy-writing.md`, section 7. The draft is not in effect.
2. **Capability naming.** D16 chose a format that embeds the connector name (`razorpay_customer-refund_1-3-0`). The vendor-neutral identifier plan (`docs/internal/designs/VENDOR-CODE-MOVE-PLAN.md`, decision 1) proposes neutral names. These conflict. The owner must decide which applies to `razorpay:refund`.
3. **Tier 1.** The design allows automatic approval within a threshold. The validator requires every approve rule to need a signed approval. Either the validator changes (a security change, with its own review and a threshold set by the owner), or tier 2 is the only approval path. Until decided, nothing reaches tier 1.
4. **Commit signing.** Commits made in this session are signed off but not signed. Signing must be fixed before any merge.

**Effect:** no code or policy changes beyond part 1. D15 stays in force until a target is chosen. The earlier proposal documents (`CAPABILITY-BINDING-PERMANENT-FIX.md` and `RAZORPAY-REFUND-POLICY-DRAFT.md`) are removed. This record and the guide replace them.

---

## D24. Record integrity for single-mode records (proposed, awaiting owner decision)

- **Reference:** D24
- **Source:** the verifier's `docs/OPERATING-MODES.md`, and the frozen-core rule in `docs/assurance/FROZEN_CORE.md`
- **Date recorded:** 2026-11-21
- **Owner:** Pavan Charak

**Question:** Production runs `CRYPTO_MODE=single`. Its records carry a schema version that is not signed, so a stored record can be changed to version 2 and checked against fewer fields. Which record integrity should single-mode records have?

**Options considered:**

1. Keep schema version 2 for single mode, and accept it with `allowLegacyV2`. No code change. The downgrade gap stays, and it closes only when hybrid is on.
2. Add a single-signature whole-record format: schema version 3, signed with the primary key over the whole record, including the version. The verifier accepts it under a named flag. This closes the gap without post-quantum keys. It changes frozen signing code, needs the frozen-core review, and needs both verifiers and the test vectors to change together.
3. Turn on hybrid mode with a cutover date (`hybridRequiredFrom`). This closes the gap for new records and adds a second key to manage.
4. Single ML-DSA-65 as the only signature. The config accepts it, but KMS signs only Ed25519, and the verifier has not been tested with a single ML-DSA-65 record.

**Recommendation:** Option 2, scheduled deliberately, not as part of an incident fix. Option 1 is the interim position, and option 3 is the route when hybrid is funded. Option 4 needs its own test before anyone relies on it.

**Owner decision (2026-11-21):** Discard schema version 2 completely. Every trust record is schema version 3. The default policy in single mode accepts whichever one signature algorithm is configured, Ed25519 or ML-DSA-65. Hybrid mode requires both. The legacy `signature` field, which covers only seven fields, is dropped from v3 records, so each record carries only the `signatures` array. The owner confirmed there are no customers, vendors or live traffic, so no existing record needs to stay verifiable. **Still required before code lands:** the frozen-core review (`docs/assurance/FROZEN_CORE.md`), a regenerated manifest, the Python and TypeScript verifiers changed together, and new test vectors.

**Effect on the documents:** none until decided. The verifier's `docs/OPERATING-MODES.md` describes the current position.

**Not changed by this decision:** the score policy, the exit criteria and the acceptance principles.

---

## D25. Long-term approach to the challenge list and gap fixes (22 November 2026)

- **Reference:** D25
- **Source:** the four open questions in `docs/assurance/CHALLENGE_MAPPING.md`, section 4; PR #767
- **Date recorded:** 2026-11-22
- **Owner:** Pavan Charak

**Question:** How should the proposed challenge list be tested and its gaps fixed, given the four open questions in the mapping?

**Owner direction (2026-11-22):** "best long term permanent fix". Recorded as adopting the durable option for each open question:

1. **Frozen cryptographic core.** Gap fixes in the frozen files follow `docs/assurance/FROZEN_CORE.md` in full: owner review, CODEOWNERS approval, then manifest regeneration in the same diff. No manifest is regenerated without review.
2. **Full challenge descriptions.** A challenge marked "needs description" gets no test until its full description is in the repository. Titles alone are not a basis for a test. The mapping document is kept current as descriptions arrive.
3. **Order of work.** The phases in `ASSURANCE_TESTING_PLAN.md` are followed in order, 1 to 5. No phase is skipped to reach another category.
4. **Scope classes.** The classes in `CHALLENGE_MAPPING.md` section 2 are adopted. "Deployment" items are checked only as repository configuration. Their runtime controls remain the deployer's responsibility, and the mapping says so.

**Readiness.** This record does not make Parmana "production ready". Readiness is the owner's judgement, measured against the exit criteria of all five phases in the plan. Until those criteria are met and recorded in `ASSURANCE_RESULTS.md`, the phase status table is the record.

**Effect on the documents:**

| Document                              | Change                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------- |
| `docs/assurance/CHALLENGE_MAPPING.md` | Section 4 items 1 to 4 now point to this record. Their status is decided. |
| `docs/ASSURANCE_RESULTS.md`           | No change from this record. Phase status is unchanged.                    |

**Not changed by this decision:** the score policy, the phase exit criteria, the acceptance principles, the frozen-core procedure, and the "needs description" rule as applied to any challenge whose description has not been supplied.

---

## D26. Permanent answers for mutation scoring and gates (22 November 2026)

- **Reference:** D26
- **Source:** the limits listed in the session of 22 November 2026, in the order they were raised; `docs/assurance/TEST_REACH.md`; `docs/assurance/REQUIREMENTS_TRACE.md`
- **Date recorded:** 2026-11-22
- **Owner:** Pavan Charak

**Question:** Four changes are needed to make mutation results and assurance gates durable. Which permanent answer applies to each?

**Owner direction (2026-11-22):** "best long term fix permanent answer". Recorded as the durable option for each:

1. **Dependent-package tests in mutation runs.** Adopted. A mutant is killed by any test in the package or in a package that depends on it. Scores produced before this change are labelled "own tests only" and are not compared with later scores. Implementation: the command runner in `stryker.config.mjs` adds the dependent packages' test paths. It takes effect for runs started after the current queue finishes, so no run mixes two definitions.
2. **Requirement gate.** Adopted. A check fails CI if any ATS ID in `REQUIREMENTS_TRACE.md` has no test name that references it. The check is report-only until the phase that owns the requirement meets its exit criteria. From then on it blocks. Nothing is exempted without a new decision record.
3. **Survivor classification gate.** Adopted. CI fails if any survivor in a critical file has no classification in `docs/assurance/survivors/`. The gate is report-only until Phase 1 classification is complete, then blocks. "Critical" means the packages that enforce authority and verify evidence: `crypto`, `envelope-verifier`, `policy`, `approval`, `execution-gateway`, `execution-control`. The list changes only by a new decision record.
4. **Timeouts and index files.** Timeouts are reported as their own figure. The headline score counts only killed mutants. `index.ts` files are included in mutation, because a wrong re-export changes the public contract.

**Not changed by this decision:** the plan's score policy (no aggregate threshold defines success), the phase exit criteria, the acceptance principles, and the frozen-core procedure.

**Effect on the documents:**

| Document                                   | Change                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------------- |
| `stryker.config.mjs`                       | Dependent-package tests added to the command runner, after the queue finishes |
| `scripts/mutation.ts`                      | Timeouts reported separately, after the queue finishes                        |
| `scripts/check-survivor-classification.ts` | Used as the gate once the phase is complete                                   |
| `docs/assurance/REQUIREMENTS_TRACE.md`     | Becomes the input to the requirement gate                                     |
| `docs/assurance/EXECUTION_PLAN.md`         | Section 9 updated: the four items are decided                                 |

---

## D27. Long-term fix for the razorpay:refund binding (19 November 2026)

- **Reference:** D27
- **Source:** D23 (open points 1 to 3); docs/guides/policy-writing.md, section 7
- **Date recorded:** 2026-11-19
- **Owner:** Pavan Charak
- **Supersedes:** D16 (capability naming)

**Owner decision (approved, all three):**

1. **Policy.** Write a new policy for the refund action from its rule, not from any existing policy. The draft in `docs/guides/policy-writing.md`, section 7, is the starting point. It goes through maker-checker with its own version before it takes effect. Nothing binds to it until it is approved.
2. **Name.** Use a neutral capability name, of the form `<domain>:<action>` (for example `payments:refund`). The connector name appears in one registry table only. The old name is removed now, with no transition window and no alias, because there are no existing users or live traffic for it. This supersedes D16, which embedded the connector name.
3. **Tier 1.** Not added. Every approval keeps a signed human approval, as the validator enforces. Automatic approval within a threshold is not part of this decision and would need its own reviewed change to the validator.

**Steps that follow (each its own change, with its own review):**

1. Maker-checker approves the new policy version (point 1). The owner's approval is needed for the signature.
2. Rename the old name to the neutral name in live code and tests, in connectors and in parmana-core, in one change per repository. Signed records (policies, evaluations, proof artifacts, the audit log and the decision log) keep the name they were signed with. They are history, not live code.
3. Bind the new name to the approved policy version in the canonical table, using the G-77 guard as amended by D23.
4. Bind the neutral name to the approved policy version, once step 1 is approved.

**Not changed by this decision:** the validator, the tier model in the design documents, and the signed records that already exist. Commit signing is a separate open item and is not decided here.

---

## D28. Schema version 3 completion and the record hash algorithm (3 December 2026)

- **Reference:** D28 (amends D24)
- **Source:** [docs/assurance/D28-DRAFT.md](assurance/D28-DRAFT.md); cryptographic agility audit of parmana-core at `83cf63f`
- **Date recorded:** 2026-12-03
- **Owner:** Pavan Charak

**Question:** D24 made every trust record schema version 3 and dropped the legacy `signature` field, but the code only partly followed it. Should the v3 format also name the hash algorithm that produced `trustRecordHash`, and should the schema version 2 path be removed in the same change?

**Options considered:**

1. Finish D24 only: remove the v2 path and the `2 | 3` type. The record hash stays implicitly SHA-256.
2. Finish D24 and add `hashAlgorithm` to the signed v3 record. The field sits inside the whole-record signature, so it is covered without changing the signed field list.
3. Option 2, and also extend the signature envelope to approvals, step-up authorizations and source answers. Recommended as a separate decision, D29.

**Owner decision (2026-12-03):** Option 2, given in this session as "Approve D28 option 2 and implement". Option 3 is not decided.

**What was implemented on branch `ccr-8581a15c-lxyo0q`:**

- `ExecutionTrustRecordCanonicalView.ts`: the schema version 2 canonical view and `hybridCanonicalExecutionTrustRecord` are removed. `hybridSignedCanonicalView` throws for any version other than 3.
- `Config.ts`: `hybridSchemaVersion` is typed `3`.
- `ExecutionTrustRecord` (shared): new optional `hashAlgorithm`. `BusinessTrustRecordBuilder` writes it before the hash is computed.
- `PostgresExecutionTrustRecordRepository` and migration `20261203120000_add_hash_algorithm_to_execution_trust_records.sql`: a nullable `hash_algorithm` column is written on insert and read back. Without this a reloaded record failed verification (found by the Postgres ordering integration test on PR #880).
- `VerificationCrypto`, `OfflineVerifier`, `parmana-verifier` (Node and Python) and the browser verifier snippet: a schema version 3 record is refused unless `hashAlgorithm` is `sha256`. The name is covered by the whole-record signatures, so changing it breaks them.
- Test vectors in `parmana-verifier` were regenerated with the generator, and the docs example record was re-signed. The generators now set `hashAlgorithm`.
- Receipts are unchanged. They still use schema version 2 (`ReceiptCrypto.ts`). This is a separate record type, outside D24, and needs its own decision.

**Status:** implemented, not reviewed. The frozen-core manifest was **not** regenerated, so `tests/assurance/frozen-core.test.ts` fails on this branch by design. It must pass after the owner's review and the manifest regeneration described in `FROZEN_CORE.md`.

**Effect on the documents:**

| Document                                    | Change                                                                                                              |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_DECISIONS.md`               | D28 recorded. D24 is completed by D28.                                                                              |
| `docs/assurance/D28-DRAFT.md`               | Superseded by this entry.                                                                                           |
| `docs/assurance/frozen-core.manifest.json`  | Regenerated in `6d7db90` after owner approval.                                                                      |
| `docs/site/cryptography/overview.mdx`       | Done: the record hash section now describes `hashAlgorithm`. The signature-migration gap is kept as a Future Claim. |
| `parmana-verifier` `test/vectors/README.md` | Done: the vector description names the `hashAlgorithm` field.                                                       |

**Not changed by this decision:** the score policy, the phase exit criteria, the acceptance principles, the frozen-core rule and procedure, and Ed25519 as the default signer.

## D29. Signature envelope for authorizations, step-up, approvals and source answers (owner decision, 10 December 2026)

- **Reference:** D29 (decided; implementation partly merged, see the status in `docs/assurance/D29-DRAFT.md`)
- **Source:** [docs/assurance/D29-DRAFT.md](assurance/D29-DRAFT.md), option 2, with the payload version bumped
- **Decision:** execution authorizations, step-up authorizations, approvals and business source answers carry a `signatures` array, as trust records do (D24, D28, D30). Each entry names its `algorithm` and `keyId`. Verification checks each entry under its own algorithm and key, applies the D30 key validity windows, and applies the downgrade guard. The payload version is bumped: execution authorizations and step-up authorizations to version 2, the approval envelope to version 3 (the approval payload was already at version 2), and source answers to version 2.
- **Owner's words:** "Best long term permanent fix" on the questions recorded in D29-DRAFT.md: where version 2 verifiers get each `keyId`'s public key (the D30 signed trust file, `key-validity.json`), and whether approvals, step-up authorizations and source answers move with authorizations (yes). "Parmana is not live", so no transition windows are kept for the replaced formats. "Drop version 1 completely" for business source answers.
- **Version 1 execution authorizations:** Version 1 execution authorizations stop being created when version 2 signing ships on the release path (the cutover). They are not refused by date: records already issued, including the production live check of 11 October 2026, must keep verifying. Until the cutover, version 1 is still signed by default, because `EXECUTION_AUTHORIZATION_PAYLOAD_VERSION` defaults to 1.
- **Not changed by this decision:** trust records (D24, D28, D30), the frozen cryptographic core, and Ed25519 as the default signer.

## D30. Signature algorithm migration for trust records (3 December 2026)

- **Reference:** D30 (completes the algorithm-agility gap left open by D24 and D28)
- **Source:** [docs/assurance/D30-DRAFT.md](assurance/D30-DRAFT.md), now superseded by this entry; cryptographic agility audit (`docs/site/cryptography/overview.mdx`, "No algorithm migration path yet")
- **Date recorded:** 2026-12-03
- **Owner:** Pavan Charak

**Question:** A deployment can move from one signature algorithm to another. Can records signed under the old algorithm still be verified, and on what terms?

**Options considered:**

1. Keep the current behaviour and document it. Records stay verifiable only while their algorithm is configured. Records under a retired algorithm become unverifiable by the server.
2. Algorithm allowlist with validity windows (recommended). Each key has a validity window, and verification dispatches on each entry's own algorithm. Retiring a key is a dated change to a trust file.
3. Re-sign historical records on each migration. Rejected: it rewrites history and breaks the record's own commitments.

**Owner decision (2026-12-03):** "Best long term permanent fix", given in this session. Taken as option 2, with the recommended answers to the two open points in the draft:

- Refusal scope: a record created at or after a key's `validUntil` is refused. Earlier records stay verifiable.
- Trust file: signed. Decided in the same session as the "best long term permanent fix" direction, so the signing scheme below is the owner's choice by that direction, not a separately recorded decision.

**What was implemented on branch `claude/crypto-agility-proposal`:**

- Phase 1, `5e1eb74`: server-side key validity windows (`KeyValidityStore.ts`, `VerificationCrypto.ts`).
- Phase 1b, `587d715`: each signature entry is verified under its own algorithm (`CryptoBootstrap.signatureProviderFor`). Downgrade guard: every key valid at creation must have signed the record. One entry per algorithm; zero entries refused.
- Phase 2, `02db098`, with the manifest regenerated in `5740dd4` after owner approval: an optional `keyValidity` input to the frozen `OfflineVerifier.ts`, with the same rules.
- Trust file signing, `4cc7fb5`: `key-validity.json` is trusted only with a detached Ed25519 signature in `key-validity.json.sig`, verified against the key pinned in `PARMANA_KEY_VALIDITY_PUBLIC_KEY_FILE`. The process refuses to start if the pinned key is unset, the signature is missing, or it does not verify.

**Status:** implemented and tested on the branch, not merged. The owner approved the phase 2 change to the frozen file. The trust-file signing change has not been reviewed by the owner. The crypto suite passed (451 tests, 1 skipped) on the last run before this entry. The frozen-core test passes with the regenerated manifest.

**Effect on the documents:**

| Document                                                             | Change                                                                                                                        |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_DECISIONS.md`                                        | D30 recorded. The D28 row was missing from the table and is added.                                                            |
| `docs/assurance/D30-DRAFT.md`                                        | Superseded by this entry.                                                                                                     |
| `docs/assurance/frozen-core.manifest.json`                           | Regenerated in `5740dd4` for `OfflineVerifier.ts`, after owner approval.                                                      |
| `docs/site/cryptography/overview.mdx`                                | "No algorithm migration path yet" replaced. This closes the open item in the D28 effects table.                               |
| `docs/site/self-hosted/configuration.mdx`                            | `PARMANA_KEY_VALIDITY_PUBLIC_KEY_FILE` added.                                                                                 |
| `docs/developer-portal/security/key-management.md`                   | Key validity windows section, signing procedure, failure modes. The "server does not check the trust file" line is corrected. |
| `docs/site/guides/choose-a-signature-provider.mdx`                   | Migration status corrected: trust records yes, authorization envelopes no.                                                    |
| `docs/site/roadmap.mdx`                                              | Migration row corrected to the same scope.                                                                                    |
| `docs/assurance/OPEN_ITEMS.md`                                       | Open: authorization envelope migration, operation of the signed file, signed trust file for `parmana-verifier`.               |
| `docs/assurance/COVERAGE_REGISTER.md`                                | Claim row added for retired algorithms and windows, with what is not covered.                                                 |
| `CHANGELOG.md`                                                       | Phase 1 and signed-file entries under Unreleased.                                                                             |
| `docs/internal/documentation-updates/2026-12-03-d30-key-validity.md` | Documentation checklist for this change.                                                                                      |

**Not changed by this decision:** the score policy, the phase exit criteria, the acceptance principles, the frozen-core rule and procedure, schema version 3 and the D28 `hashAlgorithm` rule, and Ed25519 as the default signer.

**Dated note (2026-12-03, later the same day).** The standalone verifier's trust file is now signed: `parmana-verifier` `69bb239` on branch `claude/d30-algorithm-allowlist`, not merged. The verifier also applies the downgrade guard (`321d657`). Authorization envelope migration is not decided. See [D29-DRAFT.md](assurance/D29-DRAFT.md).

**Dated note (2026-12-03, pull requests).** The owner approved the `parmana-verifier` trust-file signing change the same day. Pull requests, both open against `main` and not merged: parmana-core [#882](https://github.com/pavancharak/parmana-core/pull/882) (this entry, phases 1 to 2 and the signed key validity file) and parmana-verifier [#49](https://github.com/pavancharak/parmana-verifier/pull/49) (signed trust file and downgrade guard, Node and Python). The owner's review of `4cc7fb5` is still open.

**Owner approval (2026-12-03), recorded in the same session:** "approve the verifier trust-file change". This approves `parmana-verifier` `69bb239` (trust file must be signed; `--unsigned-trust` opt-out) and the downgrade guard in `321d657`. It does not approve the server's signed windows file (`4cc7fb5`), which remains for review. It does not merge anything to `main`. Merge and any pull request are not yet requested.

---

## D31. Policy language v2 only, and tier 1 enabled per action in the register

- **Reference:** D31 (this entry was recorded as D28 on claude/tier1-guard; renumbered on merge because D28 was taken by the schema v3 decision)
- **Source:** docs/internal/design/POLICY-V2-SPEC.md (check 21); docs/guides/policy-writing.md, sections 4 and 6; D23 and D27
- **Date recorded:** 2026-12-02
- **Owner:** Pavan Charak
- **Status:** Adopted by the owner. Recorded on branch `claude/tier1-guard`, not yet merged.

**Question.** Should policy language v2 become the only policy language, and should tier 1 (automatic approval) be available, and if so, how is it enabled?

**Options considered.**

1. Keep v1 and v2 side by side, with no tier 1.
2. Make v2 the only language, with no tier 1 for refunds. Refund policies use tier 2 only.
3. Make v2 the only language, and allow tier 1 for refunds.

**Recommendation.** Option 2 now. Tier 1 is built as a mechanism but stays off until the owner enables it for a named action. Option 3 is a separate decision, to be taken once the switch to v2 is proven.

**Owner decision.**

Pavan Charak, in reply to the proposal: "yes approve". This approves option 2, and the design in which tier 1 is enabled per action in the register, by maker-checker (a proposal by the action's owner or successor, approved by a gate owner who is neither the proposer, the owner nor the successor), with disabling immediate for the gate owner or the action's owner or successor.

**Effect on the documents.**

| Document                               | Change                                                                                                      |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| docs/internal/design/POLICY-V2-SPEC.md | Check 21 added; tier 1 enablement described in sections 5, 6, 7, 10, 11 and 12.                             |
| docs/guides/policy-templates/          | Drafts and examples added. None is in effect.                                                               |
| packages/policy, packages/api          | Tier 1 is refused unless the register enables it. v2 decision and review routes are behind the kill switch. |

**Not changed by this decision.** No policy is in effect. Tier 1 is enabled for no action. The v1 validator stays in place until the switch to v2 is approved and proven. The phase exit criteria and the score policy are unchanged.

## D32. Long-term cryptographic agility: rules 4 and 5 adopted (5 December 2026)

- **Reference:** D32 (rules 4 and 5 adopted; rules 1 to 3 and 6 to 10 open)
- **Source:** docs/assurance/D32-DRAFT.md; builds on D24, D28 and D30
- **Date recorded:** 2026-12-05
- **Owner:** Pavan Charak
- **Status:** Rules 4 and 5 adopted by the owner. Recorded on branch `claude/d32-owner-decision-rules-4-5`, not yet merged.

**Question.** What rules should govern signature algorithms, hash algorithms and historical evidence over the long term, so that changing cryptography does not change what a record means or invalidate it?

**Options considered.**

1. Keep the current state and document it, with no standing rules.
2. Adopt a set of standing rules, with each algorithm's introduction, hybrid period and retirement date as a dated decision.
3. Re-sign historical records at each migration. Rejected, as D30 already decided.

**Recommendation.** Option 2. Rule 4: sign every record hybrid (classical and post-quantum) from the first record, with no classical-only record. A classical key is retired later through its validity window in the signed trust file. A KMS-backed deployment must not be enabled until rule 7 is closed. Rule 5: never re-sign history; keep retired public keys in the trust archive; anchor each record hash with a trusted timestamp at creation so a later algorithm break cannot backdate a record.

**Owner decision.**

Pavan Charak, in reply to the request for rules 4 and 5: "best long term permanent fix". Confirmed by the owner on 2026-12-05 in the same words, in reply to a request to confirm that this is acceptance of the recommendation for rule 4 (hybrid signing from the first record) and rule 5 (never re-sign history, with timestamp anchoring). Rules 1 to 3 and 6 to 10 are not decided by this entry.

**Effect on the documents.**

| Document                        | Change                                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------------------------- |
| docs/assurance/D32-DRAFT.md     | Status changed to show rules 4 and 5 adopted, and the other rules open.                             |
| Signing path in packages/crypto | Not changed by this decision. Enforcing hybrid signing on every new record is a separate work item. |
| Timestamp anchoring (rule 5)    | Not built. It needs a trusted timestamp source, which the project does not yet have.                |

**Not changed by this decision.** The score policy, the phase exit criteria and the acceptance principles in docs/ASSURANCE_TESTING_PLAN.md. D24, D28, D30 and D31 as decided. The frozen core and its manifest. Any existing trust record, signature or archived key.

---

## D33. Standing principles for execution integrity (owner decision, 6 December 2026)

- **Reference:** D33
- **Source:** docs/assurance/D33-DRAFT.md; review of the Sentinel Integration Toolkit (read-only, commit bc21b40)
- **Date recorded:** 2026-12-06
- **Owner:** Pavan Charak
- **Status:** Decided. Option 2 chosen. Implementation not yet started.

**Question:** Should Parmana adopt seven standing principles for execution integrity: single use of each approved action, binding to authorized bytes, pinned keys and algorithms, uncertain outcomes never reported as not executed, published exclusions, evidence tied to commits, and named trust domains?

**Options considered:**

1. Keep the current state, with no standing principles.
2. Adopt all seven as standing principles now.
3. Adopt principles 1 and 4 now, and defer the rest.

**Recommendation:** Option 3 now, with option 2 as the target. Principle 3 is decided under D30 and D32 rules 1 to 3.

**Owner decision (6 December 2026):** Option 2, adopt all seven principles now. Owner's words: "best term permanent long term fix". Principles accepted: 1 to 7. Principle 3's detailed rules stay under D30 and D32 rules 1 to 3.

**Effect on the documents:** docs/assurance/D33-DRAFT.md records the decision. No code, manifest or frozen-core file is changed. Implementation of each principle is a separate work item.

**Not changed by this decision:** the score policy, the exit criteria and the acceptance principles. D24, D28, D30, D31 and D32 as decided.

---

## D34. Production signing path: hybrid through KMS, with ML-DSA-65 held in Secrets Manager (owner decision, 6 December 2026)

- **Reference:** D34 (decided; implementation and verification open)
- **Source:** OPEN_ITEMS PROD-1, KM-1, KMS-1 and SM-1; D32 rules 4 and 7; the crypto agility plan (`docs/CRYPTO_AGILITY_PLAN.md`)
- **Date recorded:** 2026-12-06
- **Owner:** Pavan Charak

**Question.** Production signs through KMS in `CRYPTO_MODE=single`, so production records are classical-only. D32 rule 4 requires hybrid signing on every record. KMS cannot sign ML-DSA-65, and the server refuses hybrid with `KEY_PROVIDER=aws-kms` at startup. Which path makes production hybrid permanently?

**Options considered.**

1. Hybrid KMS via Secrets Manager: the Ed25519 primary stays in KMS, and the ML-DSA-65 secondary is held in Secrets Manager. The path is built behind `PARMANA_HYBRID_KMS` and needs a real-key verification (KMS-1).
2. ML-DSA-65 inside KMS, so both signatures are produced under KMS. Not checked here: whether KMS supports ML-DSA in the region and account.
3. Local hybrid keys: both keys are local files, and KMS is no longer the signing key store. This moves key custody away from the production design the Doctor documents.
4. Stay classical until later, under the CRYPTO-D1 exception. Not a permanent fix.

**Owner decision.** Option 1, in reply to the question "Which should be the permanent fix?". Owner's words: "best long term permanent fixx".

**What this decides.**

- The target production signing path is hybrid, with the Ed25519 primary held in KMS and the ML-DSA-65 secondary held in Secrets Manager.
- The hybrid-with-KMS refusal stays in place until a real KMS run is recorded (KM-1). Enabling `PARMANA_HYBRID_KMS` by default for `aws-kms` is a later step, taken only after that run.
- Until then, production remains `CRYPTO_MODE=single`, and the CRYPTO-D1 exception stands.

**What this does not decide.**

- The date of the production switch.
- Where production's secondary key is held, beyond the Secrets Manager route in this entry (PROD-1).
- Retirement of key `2787acce…` (PROD-1).
- Options 2 and 3 are not rejected for later use.

**Status after adoption (6 December 2026).**

- **No code change.** The server still refuses hybrid with `aws-kms`. Production stays in single mode under the CRYPTO-D1 exception.
- **Verification is still open.** The path has never run against a real AWS KMS key. That needs an AWS sandbox account and a key, which were not available when this decision was recorded. Until a real-KMS run is recorded, enabling `PARMANA_HYBRID_KMS` by default stays blocked (KM-1).
- **Production switch date: not set.** Enabling `PARMANA_HYBRID_KMS` by default is a separate decision, taken after the real-key run.

**Effect on the documents.**

| Document                             | Change                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------- |
| docs/assurance/OPEN_ITEMS.md         | KM-1 and KMS-1 point to this decision. The verification is still open. |
| docs/CRYPTO_AGILITY_PLAN.md          | Production gap and open decision 1 marked resolved by D34.             |
| docs/assurance/D32-DRAFT.md          | Status note records the production path.                               |
| docs/internal/documentation-updates/ | A record for this update.                                              |

**Not changed by this decision.** The refusal of hybrid with `aws-kms` in the code, `PARMANA_HYBRID_KMS` (default off), the score policy, the exit criteria and the acceptance principles in docs/ASSURANCE_TESTING_PLAN.md. D24, D28, D30, D31, D32 and D33 as decided. The frozen core and its manifest. Any existing trust record, signature or archived key.

---

## D35. Determinism boundary: decision identity separated from issuance evidence (owner decision, 10 December 2026)

- **Reference:** D35 (decided; implementation open)
- **Source:** docs/assurance/D35-DRAFT.md; the signing path in `packages/crypto/src/AuthorizationSigner.ts` and the builders in `packages/runtime` and `packages/crypto`
- **Date recorded:** 2026-12-10
- **Owner:** Pavan Charak

**Question.** Authorization decisions must be deterministic, but the signed payload mixes issuance data (`issuedAt`, `nonce`, random `authorizationId`) into the decision. Re-signing the same decision gives different bytes. Where does determinism end, and how is the signing path structured so that randomness never decides authorization?

**Options considered.**

1. Document the randomness and keep the payloads as they are. Replay cannot reproduce evidence, and the invariant is untestable.
2. Split decision identity from issuance evidence. The decision identity is the hash of a canonical payload holding only decision content. Issuance data sits in an envelope that is recorded and verified but never read by the decision. Clock and random source are injected. (Recommended in D35-DRAFT.)
3. Make every ML-DSA signature deterministic. Not sufficient alone: identifiers and the clock would still vary, and deterministic signing gives up protection against fault and side-channel attacks.

**Owner decision.** Option 2, the permanent fix, with these answers to the open questions in the draft:

- **Q2, `authorizationId`:** stays per issuance. The decision hash is the stable identity compared across re-issues.
- **Q3, ML-DSA mode:** deterministic only for artifacts that must be byte-reproducible; hedged elsewhere. The per-artifact choice is recorded, and the Node 24 / OpenSSL 3.5 mode check is required before the choice is fixed.
- **Q4, timing:** the payload version bump is coordinated with D29 option 2, so authorizations, approvals and step-up records move together under one dated transition.

**What this decides.**

- Decision identity is deterministic: the same policy, authority, context and inputs give the same canonical payload bytes and decision hash.
- Nonces stay random per issuance and remain the replay control.
- Builders take the clock and random source as injected parameters.
- Existing records are not re-signed (D32 rule 5). Old payload versions remain verifiable.

**Not decided here.** The payload version number and field layout, which follow from the D29 coordination. The ML-DSA mode for each named artifact, which waits on the Node 24 check. Whether `AuthorizationSigner.ts` joins the frozen-core list.

**Not changed by this decision.** The verdict and policy engine, any existing record, signature, nonce or archived key, D30 validity windows, D34, and the frozen-core manifest.

---

## D36. Policy v2 idempotency key retention: 24 hours (owner decision, 9 December 2026)

- **Reference:** D36
- **Source:** docs/assurance/OPEN_ITEMS.md V2-1
- **Date recorded:** 2026-12-09
- **Owner:** Pavan Charak

**Question.** How long is a policy v2 idempotency key kept, so that a retry returns the stored decision instead of making a new one?

**Options considered.**

1. 24 hours (the engineering default, in `IDEMPOTENCY_RETENTION_MS`).
2. 7 days. Longer protection against late retries; more rows kept in the idempotency table.
3. 1 hour. Smaller table; a retry after an hour can produce a duplicate decision.

**Recommendation.** Option 1. It covers normal retries and keeps the table small. The engineering default was set on this basis.

**Owner decision.** Option 1: keep 24 hours.

**Effect on the documents.**

| Document                     | Change                                                         |
| ---------------------------- | -------------------------------------------------------------- |
| docs/assurance/OPEN_ITEMS.md | V2-1 marked closed by D35 (owner decision).                    |
| docs/ASSURANCE_RESULTS.md    | Dated entry records the decision. Earlier entries not changed. |

**Not changed by this decision.** The retention constant stays `IDEMPOTENCY_RETENTION_MS` (24 hours). The idempotency behaviour, the 422 response, the SDK header and the score policy are unchanged. D24 to D34 stay as decided.

---

## D37. Frozen cryptographic core: accept the approver and source key rule (owner decision, 19 December 2026)

- **Reference:** D37
- **Source:** Failing check `tests/assurance/frozen-core.test.ts` on PR #999, after the approver and source key rule (D29, D32).
- **Date recorded:** 2026-12-19
- **Owner:** Pavan Charak

**Question.** The approver and source key rule moved signature dispatch into `packages/crypto/src/providers/signature/SignatureAlgorithmRule.ts`. That changed four frozen files (`OfflineVerifier.ts`, `Ed25519SignatureProvider.ts`, `Dilithium3SignatureProvider.ts`, `assertKeyType.ts`) and added one file to a frozen directory. Should the change be accepted under D8, with the manifest regenerated after review, or should the rule move out of the frozen set?

**Options considered.**

1. Accept the change. Review the diff, then regenerate `docs/assurance/frozen-core.manifest.json`.
2. Revert the four frozen files and move the rule outside the frozen directories.

**Recommendation.** Option 1. The change does not alter behaviour: the same two algorithms, the same constants, and one comment. Option 2 would bring back the duplicate dispatch table and the algorithm literals in frozen files, which the literal ratchet exists to stop.

**Owner decision.** The owner replied "best long term permanent fix" to the two options. This record reads that as option 1. The reply was given in answer to the question above, not in a separate review of each file.

**Effect on the documents.**

| Document                                   | Change                                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `docs/assurance/frozen-core.manifest.json` | Regenerated in commit `c9623b74`. Four hashes changed and `SignatureAlgorithmRule.ts` was added. |
| `docs/assurance/FROZEN_CORE.md`            | Frozen list and a change record for this decision.                                               |
| `docs/assurance/COVERAGE_REGISTER.md`      | Section 3 notes the change.                                                                      |
| `docs/assurance/OPEN_ITEMS.md`             | D33-3 row updated. New rows for CRYPTO-P4 and VERIFIER-APPROVAL.                                 |
| `docs/internal/crypto/CRYPTO-INVENTORY.md` | Approvals row and section G revised for the approver rule.                                       |

**Not changed by this decision.** D8 stays as it is. Any later change to a frozen file still needs owner review and a regenerated manifest. The owner's review of this change was given in reply to the options above, not by a diff review; if the owner wants the diff reviewed separately, the change is recorded in `docs/assurance/FROZEN_CORE.md` and can be reverted as option 2. Phase 4 of `docs/CRYPTO_AGILITY_PLAN.md` is not closed by this decision.

---

## D38. Crypto agility phase 4 (migration tests): closed (owner decision, 19 December 2026)

- **Reference:** D38
- **Source:** `docs/CRYPTO_AGILITY_PLAN.md`, phase 4 and its exit criteria.
- **Date recorded:** 2026-12-19
- **Owner:** Pavan Charak

**Question.** Is phase 4 closed? Its exit check is "fixtures pass in CI".

**Options considered.**

1. Close phase 4 now. The fixtures and the coverage checks run in CI on every change.
2. Keep phase 4 open until a configuration change and a key rotation are each re-verified and recorded in the results log.

**Recommendation.** Option 1. The phase's cases are covered by tests that run in CI on every change: tampered algorithm (downgrade), wrong key, unknown key, expired key, compromised key, revoked key, and rotation. Each declared algorithm has vectors for both record kinds. Option 2 would add a manual procedure that CI already performs on each run.

**Owner decision.** The owner replied "best long term permanent fix" to the question. This record reads that as option 1. The reply came in answer to the question, not after a separate review of the test list.

**Effect on the documents.**

| Document                       | Change                                             |
| ------------------------------ | -------------------------------------------------- |
| `docs/CRYPTO_AGILITY_PLAN.md`  | Phase 4 note: closed as of 19 December 2026 (D38). |
| `docs/assurance/OPEN_ITEMS.md` | CRYPTO-P4 row marked closed.                       |

**Not changed by this decision.** The phase table's exit check text, and the other phases, are unchanged. Re-verification after a configuration change is performed by CI on each change; the vectors are not tied to any one configuration. Closing phase 4 does not change the owner decisions still open (production signing path, timestamp source, retention, downstream verifiers, retirement authority).

---

## D39. A trust record embeds its approvals, and a failing approval refuses the record (owner decision, 19 December 2026)

- **Reference:** D39
- **Source:** `docs/assurance/D39-DRAFT.md`; the offline approval checks in `parmana-verifier` (`628fbb1`, `e4eb514`); the D29 authorization pattern.
- **Date recorded:** 2026-12-19
- **Owner:** Pavan Charak

**Question.** Should a trust record carry the signed approvals its action relied on, and should a failing approval refuse the record? Also: where approver keys come from, and at which time an approval is checked.

**Options considered (per the draft).**

1. Embed the approvals in the record, and refuse the record when one fails (as D29 does for an authorization). Approver keys come from a signed `approvers` section of the trust file. The approval is checked at the record's `createdAt`.
2. Keep the approvals out of the record, and report approval results separately without changing a record's verdict.

**Recommendation.** Option 1, with the three sub-choices in the draft: approver keys in the trust file (1a), checked at `createdAt` (2a), and a failing approval refuses the record (3a).

**Owner decision.** The owner replied "best long term permanent fix" to the recommendation. This record reads that as accepting option 1 and the three recommended sub-choices (1a, 2a, 3a). The reply came in answer to the recommendation, after the draft was written.

**Effect.**

| Document / code                                                                                                                                    | Change                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `packages/shared` `ExecutionTrustRecord`                                                                                                           | Optional `approvals` field.                                                                              |
| `packages/policy` `UsedApproval`                                                                                                                   | Carries the signed artifact.                                                                             |
| `packages/approval` `ApprovalSignalVerifier`                                                                                                       | Records the artifact it accepted.                                                                        |
| `packages/runtime` `RuntimeContext`, `RuntimeEngine`, `BusinessTrustRecordBuilder`                                                                 | Passes the used approvals into the record.                                                               |
| `packages/storage` Postgres record repository, `supabase/migrations/20261219120000_add_approvals_to_execution_trust_records.sql`, migration bundle | `approvals_json` column, read and written.                                                               |
| `scripts/generate-verifier-vectors.ts`                                                                                                             | An `approval` mode, which writes a record with two real approvals and a negative record.                 |
| parmana-verifier `84916ba`                                                                                                                         | Node and Python: the `approvers` section, the `approvals` check, `checks.approvals`, fixtures and tests. |

**Not changed by this decision.** `ExecutionTrustRecordCanonicalView.ts` (a frozen file) is unchanged: the whole-record view already covers every top-level field, so the new field is signed without a change to it. `trustRecordHash` still covers the six canonical fields only, as before.

**Still open.** Step-up authorizations and source answers are not covered by this decision.

## D40. Business source answers and step-up authorizations are carried for offline checks (owner decision, 19 December 2026)

- **Reference:** D40
- **Source:** `docs/assurance/D29-DRAFT.md` (steps 9 to 12 and the open items); D39 (the approval pattern); the offline checks in `parmana-verifier` (`2928791`, `ae05963`).
- **Date recorded:** 2026-12-19
- **Owner:** Pavan Charak

**Question.** D29 left two envelopes outside offline verification: the business source's signed answer, and the checker's step-up authorization for a policy change. Should each be carried in the record it supports, so a verifier can check it against the source's or the checker's registered key?

**Options considered.**

1. Carry each signed artifact in the record that relies on it, and refuse the record when one fails (the D29 and D39 pattern). Source keys come from a signed `sources` section of the trust file, and checker keys from the existing `approvers` section.
2. Keep the artifacts out of the records. Their checks stay in the server, which is what happens today.

**Owner decision.** The owner replied "go ahead with the step-up and source answer format" to the proposal under option 1. This record reads that as accepting option 1.

**Where each artifact is carried (a correction to the proposal).** The proposal said the source answer would go on the trust record's trusted signal. A trust record does not hold trusted signals: the authorization carries only the signal's business conditions. So the source answer is carried on each business condition of the authorization, as `sourceAnswer`. The authorization is signed by Parmana, so the answer is covered by that signature. The step-up authorization is carried on the policy change approval record, which is the record it authorized.

**Effect.**

| Document / code                                                                                                                                                                | Change                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared` `AuthorizationBusinessCondition`, `SignedSourceAnswerRecord`                                                                                                 | Optional `sourceAnswer` on each business condition.                                                                                |
| `packages/shared` `TrustedSignalIntegrityProof`, runtime `BusinessSignalSourceAnswer`, `TrustedSignalResolver`, `RuntimeEngine`                                                | The verified signed answer travels from the source to the authorization's business condition.                                      |
| `packages/api` `HttpBusinessSignalSource`                                                                                                                                      | Keeps the verified signed answer on each observed answer, when every entry names a key id.                                         |
| `packages/shared` `PolicyChangeApprovalRecord`                                                                                                                                 | Optional `stepUpAuthorization`.                                                                                                    |
| `packages/crypto` `PolicyChangeCrypto`                                                                                                                                         | The canonical view includes `stepUpAuthorization` only when present, so records without it sign as before.                         |
| `packages/api` `governanceGuards` (`requireStepUpAuthorizationEnvelope`), `pending-policy-changes` route, `PolicyChangeApprovalService`                                        | The approve route stores the verified authorization on the record.                                                                 |
| `packages/storage` Postgres approval record repository, `supabase/migrations/20261219130000_add_step_up_authorization_to_policy_change_approval_records.sql`, migration bundle | `step_up_authorization_json` column, read and written.                                                                             |
| `python/parmana/models` (generated)                                                                                                                                            | `SignedSourceAnswerRecord`, and the new fields.                                                                                    |
| `scripts/generate-d40-vectors.ts`                                                                                                                                              | Writes a signed source answer and a signed approval record with its step-up authorization, for the verifier's tests.               |
| parmana-verifier `2928791` (Node), `ae05963` (Python, docs)                                                                                                                    | The `sources` section, `sourceAnswers` check, `verifyPolicyChangeApproval`, shared signature helpers, tests, and format reference. |

**Not changed by this decision.** `CanonicalSerializer.ts` and `TrustRecordHasher.ts` (frozen files) are unchanged. `ExecutionTrustRecordCanonicalView.ts` is unchanged, since the whole-record signature already covers the authorization.

**Limits, stated.** The step-up nonce is single-use across records, so an offline check cannot enforce it; it is reported as not checked. A condition with no `sourceAnswer` is not checked offline. A record created before this decision has no `sourceAnswer` or `stepUpAuthorization`, and is reported as not checked, not refused.

**Checked, 19 December 2026.** A whole execution trust record with a source answer on its authorization verifies offline: `scripts/generate-d40-vectors.ts` (commit `81cb0cba`) produced it, and `parmana-verifier` (`ae05963`) reported `trustRecordHash`, `signatures`, `authorization` and `sourceAnswers` all true. Tampering with the answer or the transaction is refused. The authorization in that vector is minimal, and the record was assembled by the script rather than the runtime. See `testing/documentation-update-2026-12-19-d40.md`.

**Runtime record checked, 19 December 2026.** A record produced by `RuntimeEngine` in a unit test, with a source answer on its business condition, verifies offline: `trustRecordHash`, `signatures`, `authorization`, `approvals` and `sourceAnswers` all true; tampering is refused. The runtime authorization was version 1 (the default payload version), so the version 2 path was not exercised by this check. The source answer reached the condition only because the source also supplied `sourceProof`; that defect is fixed (see below). A run with a source supplying `sourceAnswer` alone also verifies (19 December 2026, after the fix).

**Still open.** (1) The runtime check uses a test source and a test approver, not production keys or the HTTP source. (2) Defect found and fixed on 19 December 2026: `TrustedSignalResolver` copied `sourceAnswer` into the integrity proof only inside the branch that also copies `sourceProof`, so a source giving `sourceAnswer` alone lost the answer silently. The copy now sits outside that branch, with a test that fails without the change. The HTTP source always gave both, so production was not affected. (3) The step-up nonce is not checked across records. (4) Core does not enforce that checker keys appear in the trust file's `approvers` section. D29's version 1 cutover and the approver-key items stay as recorded in `D29-DRAFT.md`.

## D41. Verifier policy: phase 1 is hybrid from the first record (owner decision in part, 11 December 2026)

- **Reference:** D41 (decided in part; the other questions are open in [docs/assurance/D37-DRAFT.md](assurance/D37-DRAFT.md))
- **Source:** [docs/assurance/D37-DRAFT.md](assurance/D37-DRAFT.md), owner decision 1; [docs/internal/designs/VERIFIER-POLICY.md](internal/designs/VERIFIER-POLICY.md) section 3
- **Date recorded:** 2026-12-11
- **Owner:** Pavan Charak

**Question.** Which signatures must phase 1 of the verifier policy require?

**Options considered.**

1. Ed25519 only, as `VERIFIER-POLICY.md` question 3 proposed, with hybrid added later.
2. Hybrid from the first record: Ed25519 and ML-DSA-65 both required, as D32 rule 4 says.

**Recommendation.** Option 2. The owner has said no trust records exist yet, so there is no classical-only evidence to protect, and starting hybrid avoids a later migration.

**Owner decision.** Option 2: "Agreed, make phase 1 hybrid from the first record."

**Effect on the documents.**

| Document                                                    | Change                                                        |
| ----------------------------------------------------------- | ------------------------------------------------------------- |
| docs/assurance/D37-DRAFT.md                                 | Owner decision 1 recorded as decided. Status updated.         |
| docs/internal/designs/VERIFIER-POLICY.md                    | Phase 1 row, question 3 and section 4 updated to match.       |
| docs/assurance/OPEN_ITEMS.md                                | D41-POLICY row updated: phase 1 decided, five decisions open. |
| docs/assurance/updates/2026-12-11-phase1-hybrid-decision.md | Documentation update record for this decision.                |

**Not changed by this decision.** The code is unchanged: the `CRYPTO_MODE` default (`single`), the runtime signing path and production configuration. Hybrid under `KEY_PROVIDER=aws-kms` is still refused until KM-1 is recorded (D34). Production signs classically only (PROD-1, CRYPTO-D1) until its signing path can produce both signatures. The policy file, the timestamp source and owner decisions 2 to 6 in D41 stay open. D32 rule 4 and CRYPTO-D1 are not changed.

---

## D42. Policy approval verification uses the reviewed registry; self-hosted uses its own key (owner decision, 30 December 2026)

- **Source:** Production incident, 2026-12-29 and 2026-12-30 (OPS-1). Owner request: "best long term permanent fix".
- **Date recorded:** 2026-12-30
- **Owner:** Pavan Charak

### Question

Policy approval records are signed with a key the server no longer holds (`alias/default`). How should approvals be verified, in hosted production and in self-hosted deployments?

### Options considered

1. Keep verifying against live KMS. Rejected: a deleted or re-pointed alias makes old, valid approvals unverifiable.
2. Verify hosted production against the reviewed registry only (pinned keys in `governance/policy-approval-keys.json`). Self-hosted deployments use their own approval key as the trust root, set by the self-hosted compose file only.
3. Use one trust root for both. Rejected: the quickstart mints a key at first start that is not in the reviewed registry, so the quickstart could never verify its approvals.

### Recommendation

Option 2. Hosted production never reads an operator-supplied key file. The override is honoured only under NODE_ENV=test or PARMANA_DEPLOYMENT_MODE=self-hosted, and refused otherwise.

### Owner decision

Owner asked for the best long term permanent fix, then approved implementing option 2 ("yes"). Implemented in #1124 (merged 2026-12-30).

### Effect on the documents

| Document                                  | Change                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| `docs/site/self-hosted/configuration.mdx` | Documents `policy-approval-keys.json` and the two self-hosted variables. |
| `docs/assurance/OPEN_ITEMS.md`            | Section 11: OPS-1 resolved, OPS-1a delivered.                            |

### Not changed by this decision

- Hosted production still refuses the override.
- The reviewed registry and its review process are unchanged.
- Approvals signed with a rotated self-hosted key stop verifying after rotation. Re-approval is required.

## D43. Who approves executor production deploys (owner decision, 1 January 2027)

- **Reference:** D43
- **Source:** REL-6, [docs/assurance/OPEN_ITEMS.md](assurance/OPEN_ITEMS.md)
- **Date recorded:** 2027-01-01
- **Owner:** Pavan Charak

### Question

Who approves a production deploy of parmana-executor through the gated workflow (`deploy-production.yml`, environment `production`)?

### Options considered

1. A reviewer other than the owner. Rejected for now: there is no second reviewer on the project.
2. The owner approves each production deploy personally.

### Owner decision

"i will approve". The owner approves each production deploy himself, in the `production` environment, after the deploy run is started.

### Effect on the documents

| Document                       | Change                                                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `docs/assurance/OPEN_ITEMS.md` | REL-6: the approver question is closed. Self-review blocking in the `production` environment remains open. |

### Not changed by this decision

- Git auto-deploy stays off. Production deploys only through the gated workflow.
- The `production` environment still allows self-review. Blocking it is a separate owner decision and is not made here.

## D44. Self-review in the production environment stays allowed (owner decision, 1 January 2027)

- **Reference:** D44
- **Source:** REL-6, [docs/assurance/OPEN_ITEMS.md](assurance/OPEN_ITEMS.md); follows D43
- **Date recorded:** 2027-01-01
- **Owner:** Pavan Charak

### Question

Should the `production` environment block self-review, so that the person who starts a production deploy cannot also approve it?

### Options considered

1. Block self-review. Rejected for now: the owner is the only approver, so blocking it would stop every production deploy.
2. Allow self-review. The owner approves his own deploys, as D43 sets.

### Owner decision

"no". Self-review stays allowed. Blocking it is not needed while the owner is the only approver.

### Effect on the documents

| Document                       | Change                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| `docs/assurance/OPEN_ITEMS.md` | REL-6: the self-review question is closed. The Vercel token renewal is recorded as an open item. |

### Not changed by this decision

- D43 stands: the owner approves each production deploy.
- Revisit this when a second approver exists.

## D45. Execution evidence records an explicit outcome: success, failed or unknown (owner decision, 1 January 2027)

- **Reference:** D45
- **Source:** ACC-1, [docs/assurance/OPEN_ITEMS.md](assurance/OPEN_ITEMS.md); gap report EXE-007, PRV-004, SYS-007
- **Date recorded:** 2027-01-01
- **Owner:** Pavan Charak

### Question

Should execution evidence record the outcome as success, failed or unknown, rather than as a boolean `success`?

### Options considered

1. Keep `success: boolean`. Rejected: an unknown outcome reads as a failure, and the evidence cannot show that the outcome is unknown.
2. Replace the boolean with an explicit outcome field of three values: `success`, `failed`, `unknown`. Read the existing boolean records as `success` or `failed`.

### Owner decision

"approve both best long term permanent fix". Option 2.

### Conditions

- The change touches the canonical form that evidence is signed over. If `ExecutionTrustRecordCanonicalView` or `CanonicalSerializer` changes, it is a change to the frozen cryptographic core (D8), and needs the owner's review before it lands.
- Existing signed records stay verifiable. The new field is read alongside the old boolean, and no record is re-signed.

### Effect on the documents

| Document                       | Change                                                                                                                                 |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/assurance/OPEN_ITEMS.md` | ACC-1: decided (D45), Option A chosen. Steps 1 to 4 merged (#1173 to #1179); executor #21 and verifier #70 merged. Step 6 not started. |

### Status

Steps 1 to 3 are merged: the helper and outcome field (#1173), the spend sum reads the outcome (#1174), and new records state their outcome (#1175). The reconciliation link (step 1 of `docs/product/D45-STEP4-PLAN.md`) is in review as #1177: reconciled outcomes attach evidence and complete or fail the execution. The owner chose Option A: an execution whose outcome is unknown is recorded in the signed trust record. Step 2 is merged (#1179): when the connector may have acted, the execution stays PROCESSING with evidence whose outcome is `unknown`, and reconciliation replaces it with the final outcome. Merged as #1179. The executor (parmana-executor #21) now answers an ambiguous vendor failure as `502 EXECUTION_OUTCOME_UNKNOWN`, not `success: false`. Deployed to production on 2027-01-02 (parmana-executor Actions run 53250386258, on main). The post-deploy checks passed, but they do not exercise this answer. The offline verifier treats unknown evidence as not checked (parmana-verifier #70, merged). Whole signed records carrying unknown evidence are verified by parmana-verifier #71, merged. Step 6 (stop writing the old boolean) is not started and needs its own decision.

### Not changed by this decision

- The evidence signature and the existing records.
- The frozen-core manifest.

## D46. Authority grants carry a version, recorded on the authorization (owner decision, 1 January 2027)

- **Reference:** D46
- **Source:** ACC-2, [docs/assurance/OPEN_ITEMS.md](assurance/OPEN_ITEMS.md); gap report PRV-002, DEC-004
- **Date recorded:** 2027-01-01
- **Owner:** Pavan Charak

### Question

Should each authority grant carry its own version, and should the authorization record that version?

### Options considered

1. Rely on the policy version and the grant ID. Rejected: a grant that is changed or revoked has no version to cite, so an auditor cannot tell which grant state was used.
2. Give each grant a version that increases with each change, and record that version on the authorization.

### Owner decision

"approve both best long term permanent fix". Option 2.

### Conditions

- Grants created before this change are version 1, so existing grants stay valid.
- The version is set by the approved grant change, as the grant is now.

### Effect on the documents

| Document                       | Change                                |
| ------------------------------ | ------------------------------------- |
| `docs/assurance/OPEN_ITEMS.md` | ACC-2: decided (D46) and implemented. |

### Status

Implemented. Steps and pull requests: step 1 version field and column (#1167); step 2 decision reference carries the version (#1168); step 3 signed authorization carries `grantVersion` (#1169); step 4 revoke increments the version (#1171). The implementation plan is `docs/product/D45-D46-IMPLEMENTATION-PLAN.md`. Postgres behaviour is checked by CI integration tests, not by the unit tests alone.

### Not changed by this decision

- The approval process for grant changes.
- The policy versioning that already exists.
