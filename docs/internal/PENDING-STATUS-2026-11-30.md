# Pending work, status at 2026-11-30

This supersedes the list in PENDING-2026-11-30.md, which was written earlier in the day. Items are grouped by who must act. Gap IDs refer to VERIFICATION-GAPS.md; issue numbers are in parmana-core.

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

## B. Engineering work that can proceed

| #   | Work                                                                                       | Status                                                                                                                    | Gap or issue                  |
| --- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| B1  | Route-level test that checks the stored fingerprint against the registered key             | Not written                                                                                                               | G-168, #865                   |
| B2  | Run the storage and Postgres integration tests for approverKeyId                           | Not run                                                                                                                   | claim 2.60                    |
| B3  | Apply the approverKeyId migration to a real database, and confirm an older row still reads | Not done; only a local test database                                                                                      | claim 2.60                    |
| B4  | Checker key status and effective date in the registry                                      | Not started                                                                                                               | G-166, #863                   |
| B5  | Signed checkpoints and an inclusion proof for the policy v2 evidence log                   | Design only                                                                                                               | G-163 to G-165, #860 to #862  |
| B6  | Gateway and key custody review                                                             | Not started                                                                                                               | G-170, #867                   |
| B7  | Signal wording in the brief and claims                                                     | Not started                                                                                                               | G-172, #869                   |
| B8  | Conformance harness against live records                                                   | Harness built and pushed to parmana-verifier `claude/conformance-harness` (4cc022d); runs only on the test vectors so far | Readiness condition 2         |
| B9  | Envelope version 2 across the three verifiers, after A5                                    | Not started                                                                                                               | DESIGN-VERIFIER-LIMITS.md 3.3 |
| B10 | Partner key distribution (signed key list), after A3                                       | Not started                                                                                                               | G-173, #870                   |
| B11 | Shared decision format and verifier library                                                | Not started                                                                                                               | G-174, #871                   |

## C. Open pull requests and branches

| Item                                          | State                                               | Action needed                                                                      |
| --------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------- |
| parmana-core #859                             | Draft; body says the fingerprint change was not run | Update the body to match the test results, then mark ready when B1 and B2 are done |
| parmana-docs #26 (verifier vision note)       | Open                                                | Review. The branch is two commits behind `main`, which do not touch the file       |
| parmana-docs #25                              | Merged                                              | None                                                                               |
| parmana-verifier `claude/conformance-harness` | Pushed; no PR                                       | Open a PR only if you ask                                                          |
| parmana-core `claude/amazing-pascal-twx2wc`   | Last commit cc5bdcb                                 | Covers the design notes, readiness assessment, claim 2.60 update, and gap table    |

## D. Issues

Thirteen tracking issues, #860 to #872, one per open gap G-163 to G-175. Issue #865 (G-168) and PR #859 both need their text updated, since the tests have now been run.

## E. Drafts not sent or submitted

- Anonymous Winter School Q&A questions, including the question on checkpoint intervals and the question on post-quantum signatures versus structural limits. Not submitted; needs your choice of question and whether it is a Question or Feedback.
- LinkedIn post about the school and Parmana. Not posted.
- A connection invitation to "John" sent earlier. Withdraw it if it was not intended.
- Profile headline changed to "Decentralised Trust". Confirm it is what you want.

## F. Repository and environment

- The Windows checkout has two untracked infra files, `infra/parmana-prod-signing/restore.tfplan` and `vercel-signer-trust.json`. Their contents are unknown, and they must not be committed until reviewed (G-21).
- The Windows checkout may still have a merge in progress for the learnings document from the earlier conflict. Check `git status` before the next commit there.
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
