# Independent audit: scope of work

**Status:** DRAFT, 2026-12-07. For review by the owner before it is sent to any auditor.
**Owner:** Pavan Charak (repository owner). **Auditor:** [to be selected].
**Repository:** `pavancharak/parmana-core`, branch `claude/new-session-1m4iul` (or `main` once the change is merged).

## 1. Why this audit

Parmana authorizes and evidences automated actions on business systems. No independent audit has been completed. The reviews so far were internal, including four passes over the authorization path (threat model, section 8). This audit tests the controls that Parmana claims, and the changes made since the last internal review.

## 2. Objectives

1. Test the claims in `THREAT-MODEL.md` (T1 to T18) against the code at a fixed commit, and report whether each control holds, is partial, or is absent.
2. Test the authority grant controls, which have changed recently: per-request limits, cumulative caps, the decision and release split, and the cap windows.
3. Test the approval screen against the injection case: the requester writes text that a person might read and sign.
4. Test the signing and verification of the authorization payload, including the new optional `contextDigest` field, and the offline correspondence check that compares it with each execution's record.
5. Give a written report with findings ranked by severity, and a retest of the fixes.

## 3. Commit range and the change under review

Base: `31cf580`. Head: the commit the audit is run on, to be fixed at the start of the audit (currently `aa6346f`).

Commits under review. The six pre-merge commits from the first draft were squashed into `50c735c` on `main` when PR #938 merged, so the audit uses that SHA. Two commits follow it:

| Commit     | Change                                                                                  |
| ---------- | --------------------------------------------------------------------------------------- |
| `50c735c`  | Cumulative caps, approval-screen separation and the context digest (PR #938, squashed). |
| `fa1b7282` | Offline correspondence check for the signed context digest, and the gateway records it. |
| `aa6346f`  | Regenerated Python evidence model for the new correspondence field.                     |

Size: 58 files, 2,525 lines added and 67 removed, from `31cf580` to `aa6346f` (`git diff --shortstat 31cf580..aa6346f`). Most of the new code is in `packages/runtime/src/authority/`, `packages/storage/src/postgres/PostgresCumulativeLedger.ts`, `packages/policy/src/v2/` (approval view and screens) and the migrations in `supabase/migrations/`.

## 4. In scope

| Area                                | Where                                                                                                                                                                  | What to examine                                                                                                                                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authority grants                    | `packages/runtime/src/authority/AuthorityGrantEvaluator.ts`, `packages/api/src/routes/authority-grants.ts`                                                             | Fail-closed behavior (AUTHORITY_UNCLEAR, NOT_AUTHORIZED, AUTHORITY_EXPIRED); limit validation; maker checker for grant changes.                                                                       |
| Cumulative caps                     | `packages/shared/src/repositories/cumulative-ledger.ts`, `packages/storage/src/postgres/PostgresCumulativeLedger.ts`, migrations `20261207120000` and `20261208120000` | Atomicity of the check and the write; concurrent requests across processes; deadlock avoidance; negative amounts; release never below zero; window keys (UTC).                                        |
| Decision and release split          | `packages/runtime/src/RuntimeEngine.ts` (`decide`, `execute`)                                                                                                          | A decision alone reserves nothing; a probe reserves nothing; a released request reserves once; the reservation is released on every path that does not release.                                       |
| Other routes that read grant limits | `packages/api/src/routes/inbound-checks.ts`, `packages/api/src/routes/inbound-decisions.ts`                                                                            | They refuse grants with a cumulative cap instead of ignoring it. Check for any other route that reads `grant.limits`.                                                                                 |
| Approval view and screens           | `packages/policy/src/v2/approvals.ts`, `render.ts`, `console.ts`                                                                                                       | Requester text is escaped and kept in its labelled block; the digest covers every displayed field; the approvals screen lists only items the viewer may decide and has no controls that change state. |
| Authorization signing               | `packages/crypto/src/AuthorizationSigner.ts`, `packages/shared/src/domain/execution-authorization.ts`, `packages/runtime/src/RuntimeAuthorizationSigner.ts`            | Canonicalization covers the new `contextDigest` field; a payload without the field is unchanged; verifiers handle unknown fields as intended.                                                         |
| Intent validation                   | `packages/runtime/src/validators/BusinessTransactionValidator.ts`                                                                                                      | `contextDigest` must be 64 lowercase hex characters; the check cannot be bypassed by a non-string value.                                                                                              |
| Offline correspondence check        | `packages/crypto/src/ExecutionCorrespondenceOffline.ts`, `packages/shared/src/domain/execution-correspondence.ts`, `ExecutionGateway.ts` (`correspondenceFor`)         | Context digest and the other correspondence fields are compared fail-closed; the report shows the digest.                                                                                             |
| Database                            | Migrations `20261207120000`, `20261208120000`; `scripts/apply-all-migrations.sql` (generated)                                                                          | Row level security; the primary key; the CHECK on `total`; that the generated bundle matches the migration files.                                                                                     |
| Threat model claims                 | `THREAT-MODEL.md` T1 to T18, section 7 (prompt injection) and section 9 (stated limits)                                                                                | Each claim, its evidence, and each stated limit.                                                                                                                                                      |

## 5. Out of scope

- The downstream systems (Paytm, HubSpot, GitHub, Slack, external endpoints) and their credentials. The threat model treats them as outside Parmana.
- The AI agent and its model. Parmana does not detect prompt injection and does not claim to. The audit may test what Parmana does with injected text in a request, but not whether the agent can be injected.
- The hosting platform, its network and TLS, and network egress policy (threat model assumptions 8 and 9).
- The approval tool that signs approvals. The screens in this repository are read only.
- The behavior of human approvers. Whether a person reads an approval closely is a limit the threat model states (T2, T3), not a control to test.
- Key generation and custody in AWS KMS or on disk, beyond checking that the code uses the configured provider. Key ceremonies are a separate review.
- Performance and availability under load (threat model T16 states no load guarantee).
- Parameter binding of every field (RFC-0027). Partly built: artifact-format approvals are tested end to end; the review-queue path and the exclusion rule are not built.

## 6. Claims to test (the ones this audit must confirm or refute)

Each claim is written so that it can fail.

1. **Caps hold under concurrency.** Two or more processes that share one PostgreSQL database never release requests whose total would exceed a cap. Evidence to check: `postgres-cumulative-ledger.integration.test.ts` (30 concurrent requests across two pools accept exactly 11 of a cap that fits 11). The auditor should reproduce this and try to break it, for example with more processes, longer transactions, or failures between the check and the write.
2. **Only released requests consume budget.** A probe or a decision that is not released changes no total. Evidence: `authority-cumulative-engine.test.ts`.
3. **A reservation is not lost or doubled on failure.** A failed release, an approval race at the APPROVED write, or a failed enforce gives the amount back. A failed release of the ledger itself leaves budget in use (the strict side). Check every path that reserves.
4. **A ledger outage refuses, never releases.** Without a configured ledger, or when it cannot be read or written, the request is refused (AUTHORITY_UNCLEAR or refused at reserve). It is not released without the cap.
5. **Negative and non-numeric amounts cannot lower a total or bypass a cap.**
6. **Day windows use UTC and reset at midnight**, and do not affect grant-window totals.
7. **The approval view separates the requester's text.** Injected instructions in the reason do not change displayed values, do not change the digest in a way that hides them, and cannot be rendered as markup.
8. **The approver's digest covers what is displayed.** A changed displayed field produces a different digest, and signing a different view is refused (`signApproval` checks the digest).
9. **The context digest is validated and signed as given.** Malformed digests are refused at intake. A released request carries the digest in its signed payload. A request without one carries none. Verifiers reject a payload whose signed fields have been altered.
10. **Existing grant behavior is unchanged** for grants without the new fields (per-request limits, expiry, revocation, maker checker).

## 7. Method

- Code review of the in-scope files at the fixed commit, against the claims above.
- Threat model walk-through: for each T1 to T18 and each stated limit, run or read the evidence named in `THREAT-MODEL.md` and report whether it still holds.
- Run the existing suites against a PostgreSQL 16 instance with the migration bundle applied. Record the command, commit, and counts. The last internal run was 255 files and 2,248 tests, with `TEST_DATABASE_URL` and `ALLOW_LIVE_SUPABASE=1` set to a local database.
- Write additional adversarial tests where the existing ones do not reach: for example, a concurrent release crossing a window boundary, a digest that is valid hex but for a different request, and injected markup in every displayed field.
- Review the migrations against a copy of production schema. Confirm the generated bundle matches the migration files.

Auditors should not run tests against the production database, and should not use production credentials. Use a staging or local copy.

## 8. Access the auditor needs

- Read access to the repository at the fixed commit, including `docs/` and `THREAT-MODEL.md`.
- A test environment: a PostgreSQL 16 instance (a local container is enough) and the Node version in `package.json`.
- The internal evidence: `docs/internal/VERIFICATION-GAPS.md`, `docs/internal/CLAIMS.md`, the scenarios in `evaluations/scenarios.json`, and the incidents log `04-INCIDENTS-LOG.md`.
- A named contact for questions, who can answer about design intent without writing the findings for the auditor.
- No production access. No real keys. Test keys are generated by the repository's scripts.

## 9. Deliverables and schedule

| Deliverable                                                               | Due    |
| ------------------------------------------------------------------------- | ------ |
| Kick-off call, confirm commit and scope                                   | Week 1 |
| Draft findings with severity (critical, high, medium, low, informational) | Week 3 |
| Owner response to each finding                                            | Week 4 |
| Retest of fixes, and final report                                         | Week 5 |

Each finding states: the claim it tests, the evidence, a reproduction, the severity, and a recommendation. The final report names what was tested, what was not, and the commit.

Timeline dates are placeholders until an auditor is selected: `[date]`.

## 10. What the audit does not prove

Stating these in advance so that no one reads the report as more than it is.

- It checks the code at one commit. Later commits are not covered.
- It does not prove that the threat model is complete. It tests the claims that the threat model makes.
- It does not test the agent, the approver's judgment, or the downstream systems.
- The cap window is UTC and the cap is per grant. A caller that holds several grants gets a separate cap for each.
- RFC-0027 is partly built. Artifact-format approvals cover every parameter. Review-queue approvals cover the displayed values only, and the exclusion rule is not built.

## 11. Owner decisions needed before the audit starts

1. Confirm the commit to audit. The change in this draft ends at `aa6346f`.
2. Confirm the auditor's independence from the project and the budget.
3. Confirm whether the audit should wait for the migration to run in production (section 4 of the migration runbook), or test the code only.
4. Confirm whether the audit should cover the whole repository, or only the areas in section 4.
