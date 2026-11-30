# Pending work, status at 2026-11-30

This supersedes the list in PENDING-2026-11-30.md, which was written earlier in the day. It is updated for work finished since. Items are grouped by who must act. Gap IDs refer to VERIFICATION-GAPS.md; issue numbers are in parmana-core.

## A. Needs an owner decision

| #   | Decision                                                                                    | Why it matters                                                   | Gap or issue                             |
| --- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------- |
| A1  | Format of the key-to-person registry: a registry file, or a field on each credential        | An approval record shows which key approved, not which person    | G-167, #864                              |
| A2  | Policy name or names that `POLICY_CHANGE_CHECKERS` gives to the named checker               | Production approvals cannot be recorded until set                | G-169, #866                              |
| A3  | Who holds the offline root key for the verifier's signed key list, and how it rotates       | Partners need a trust root they can check against                | G-173, DESIGN-VERIFIER-LIMITS.md 3.1     |
| A4  | Single-use option for each action class: gateway confirmation, or local only                | Two partners can each accept one envelope                        | DESIGN-VERIFIER-LIMITS.md 3.2            |
| A5  | Whether envelope version 2 (approval reference) goes ahead, and the first partner           | Needs changes in three verifiers and the API                     | DESIGN-VERIFIER-LIMITS.md 3.3            |
| A6  | Checkpoint interval and external witness for the evidence log                               | Sets how long a rewrite can go undetected                        | G-163 to G-165, #860 to #862             |
| A7  | Whether checker and partner identities should be DIDs                                       | Design option only                                               | G-175, #872                              |
| A8  | Privacy review: whether production evidence records hold personal data                      | Decides whether erasure is a problem                             | G-171, #868                              |
| A9  | Which external reviewer to commission for the verifier, and the scope                       | Condition 1 of the verifier readiness assessment                 | READINESS-PARMANA-VERIFIER-2026-11-30.md |
| A10 | Who the two named operators are for production, with their own credentials and step-up keys | The maker and checker separation is code-only until this is done | Brief item 6; claim 2.45                 |
| A11 | Whether to add the scheduled and post-merge workflows as merge gates                        | The merge gate is eight checks today                             | Ruleset `main-protection`                |

## B. Engineering work

| #   | Work                                                                                       | Status                                                                                                                                                                                                | Gap or issue                  |
| --- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| B1  | Route-level test that checks the stored fingerprint against the registered key             | Open. Not written.                                                                                                                                                                                    | G-168, #865                   |
| B2  | Run the storage and Postgres integration tests for approverKeyId                           | Partly done. The 11 approval-record unit tests in 3 files pass on Node 24.22.2. Storage and Postgres integration tests not yet run.                                                                   | claim 2.60                    |
| B3  | Apply the approverKeyId migration to a real database, and confirm an older row still reads | Open. Applied only to the local sandbox test database.                                                                                                                                                | claim 2.60                    |
| B4  | Checker key status and effective date in the registry                                      | Open. Not started.                                                                                                                                                                                    | G-166, #863                   |
| B5  | Signed checkpoints and an inclusion proof for the policy v2 evidence log                   | Open. Design only.                                                                                                                                                                                    | G-163 to G-165, #860 to #862  |
| B6  | Gateway and key custody review                                                             | Open. Not started.                                                                                                                                                                                    | G-170, #867                   |
| B7  | Signal wording in the brief and claims                                                     | Open. Not started.                                                                                                                                                                                    | G-172, #869                   |
| B8  | Conformance harness against live records                                                   | Partly done. Harness built and pushed to parmana-verifier `claude/conformance-harness` (4cc022d). 16 of 16 existing cases match, and a negative control fails as it should. Live records not yet run. | Readiness condition 2         |
| B9  | Envelope version 2 across the three verifiers, after A5                                    | Open. Not started.                                                                                                                                                                                    | DESIGN-VERIFIER-LIMITS.md 3.3 |
| B10 | Partner key distribution (signed key list), after A3                                       | Open. Not started.                                                                                                                                                                                    | G-173, #870                   |
| B11 | Shared decision format and verifier library                                                | Open. Not started.                                                                                                                                                                                    | G-174, #871                   |

## C. Open pull requests and branches

| Item                                          | State                                                                            | Action needed                                                                                            |
| --------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| parmana-core #859                             | Draft. Body still says the fingerprint change was not run, which is out of date. | Update the body. Keep as draft until B1 is done.                                                         |
| parmana-docs #26 (verifier vision note)       | Open                                                                             | Review. The branch is two commits behind `main`, which do not touch the file.                            |
| parmana-docs #25                              | Merged                                                                           | None                                                                                                     |
| parmana-verifier `claude/conformance-harness` | Pushed; no PR                                                                    | Open a PR only if you ask.                                                                               |
| parmana-core `claude/amazing-pascal-twx2wc`   | Last commit e88f70f                                                              | Contains the design notes, readiness assessment, claim 2.60 update, gap table, and this status document. |

## D. Issues

Thirteen tracking issues, #860 to #872, one per open gap G-163 to G-175. Issue #865 (G-168) still needs its text updated: the signature tests have now been run, and only the route-level test remains.

## E. Drafts not sent or submitted

- Anonymous Winter School Q&A questions, including the question on checkpoint intervals and the question on post-quantum signatures versus structural limits. Not submitted; needs your choice of question and whether it is a Question or Feedback.
- LinkedIn post about the school and Parmana. Not posted.
- A connection invitation to "John" sent earlier. Withdraw it if it was not intended.
- Profile headline changed to "Decentralised Trust". Confirm it is what you want.

## F. Repository and environment

- The Windows checkout has two untracked infra files, `infra/parmana-prod-signing/restore.tfplan` and `vercel-signer-trust.json`. Their contents are unknown, and they must not be committed until reviewed (G-21).
- The Windows checkout may still have a merge in progress for the learnings document from the earlier conflict. Check `git status` before the next commit there.
- `pavancharak/parmana-verifier` is attached to this session and cloned. Its test suite passes on Node 24.22.2 (103 of 103).
- `pavancharak/pavancharak` is not attached to this session.
- The local test database in the sandbox is not a deployment. Nothing has been applied to production.

## G. Order of work

1. A10 and A2: name the operators and the policy scope. This unlocks production approvals and B2 and B3 against real data.
2. B1, B2, B3: finish the approver-key work, then mark #859 ready.
3. A1 and B4: decide the registry format and build key status.
4. A3, then B10: decide the root key, then build the signed key list.
5. A9: commission the verifier review. In parallel, A6 and B5 for the evidence log.
6. A4, A5, then B9: single-use option, then envelope version 2.
7. B8 against live records, once a deployment exports them.

## H. Completed work

Commit references are on parmana-core `claude/amazing-pascal-twx2wc` unless stated.

**Approver key binding (code and tests)**

- Approval records store `approverKeyId`, included in the signed payload, with a nullable migration (`20261130140000`). Committed in the approver-key binding change, pushed as 5749196f and the commits that follow it.
- The stored value is a server-derived SHA-256 fingerprint of the checker's registered step-up key, not the client's `keyId` label. Committed as the fingerprint fix.
- The signature test `PolicyChangeApproverKeyId.test.ts` was written and passes, together with the two existing approval-record unit files: 3 files, 11 tests on Node 24.22.2 on 2026-11-30.
- The full pre-push preflight passes on the branch head: 515 test files, 4,768 tests.

**Documentation and claims**

- Brief item 6 states the maker-checker gap precisely (parmana-docs 9debb06).
- Claim 2.60, a dated note under 2.45, the changelog entry, gaps G-163 to G-175 and the regenerated gap table: 73583a6. G-168 status updated: f4be0a1.
- Learnings document, sections 1.11 to 1.13: c9b99a0. Sections 1.15 and Parts 6 and 7 (talk notes, consolidated gaps and opportunities): d624b4e.
- Design note on the three partner-verifier limits: 4e13c5f.
- Design note on the long-term verifier vision: c5fecb7 (parmana-core). A copy is in parmana-docs under `design/` (fc7695d), in PR #26.
- Readiness assessment of parmana-verifier: cc5bdcb.
- This status document: e88f70f.

**Tracking and pull requests**

- Thirteen tracking issues, #860 to #872, one per open gap G-163 to G-175.
- parmana-core #859 (draft) and parmana-docs #26 opened.

**Verifier**

- parmana-verifier attached and cloned at 6399404.
- Test suite run on Node 24.22.2: 103 of 103 pass.
- Conformance harness built: `scripts/conformance.mjs` and `docs/CONFORMANCE.md`, pushed to `claude/conformance-harness` (4cc022d). It runs both the Node and Python verifiers on one set of cases, and checks that they agree.

**Environment**

- Node 24.22.2 installed in the sandbox, and a local Postgres 16 test database on port 54329 with 67 migrations applied. Both are for testing only.
