# Documentation update: D41 draft for the permanent verifier policy

- **Date:** 2026-12-11
- **Trigger:** owner request to add the documentation first for the best long-term permanent fix for signature algorithm agility. The owner asked for the documentation to be written before any implementation.
- **Commit:** recorded in the commit that adds this file.
- **Branch:** `claude/new-session-k7el7k`. Documentation only. No pull request is open.
- **Base commit checked:** `b350221524dc8d06c263b73428e2894cc80b0ffb`.

## Documents checked

| Document                                                        | Changed   | Reason                                                                                                                       |
| --------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`                                | no        | No plan, phase or exit criterion changed.                                                                                    |
| `docs/ASSURANCE_TESTING_STANDARD.md`                            | no        | No standard requirement changed.                                                                                             |
| `docs/ASSURANCE_RESULTS.md`                                     | no        | No test was run, so no results entry is required.                                                                            |
| `docs/ASSURANCE_DECISIONS.md`                                   | no        | D41 is a proposal, not a decision. Decided items only are recorded here.                                                     |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`                            | no        | Explains the plan for readers. The plan did not change.                                                                      |
| `CLAUDE.md`                                                     | no        | Rules unchanged.                                                                                                             |
| `docs/assurance/D37-DRAFT.md`                                   | yes (new) | Proposed decision for the permanent verifier policy.                                                                         |
| `docs/assurance/OPEN_ITEMS.md`                                  | yes       | New row for D41 linking to the draft.                                                                                        |
| `docs/CRYPTO_AGILITY_PLAN.md`                                   | yes       | Pointer to D41 from the open decisions section.                                                                              |
| `docs/internal/designs/VERIFIER-POLICY.md`                      | no        | Design already exists. Its status is unchanged because the owner has not decided its questions.                              |
| `docs/assurance/D32-DRAFT.md`                                   | no        | Its statement on verification is checked against the code in D41, Finding 1. The owner decision recorded there is unchanged. |
| `docs/assurance/FROZEN_CORE.md` and `frozen-core.manifest.json` | no        | No frozen file changed.                                                                                                      |

## Checks

- [x] Each factual claim was checked against the repository:
  - `packages/crypto/src/OfflineVerifier.ts` lines 217 to 226: both signatures required only when `hybridRequiredFrom` is passed. Read directly.
  - `OfflineVerifier.ts` lines 221 to 222: the cutover is compared with `createdAt`. Read directly.
  - `docs/internal/designs/VERIFIER-POLICY.md`: sections 1 to 7 read in full. The seven open questions and the phase 1 starting point are quoted from it.
  - `docs/assurance/D32-DRAFT.md` and `docs/CRYPTO_AGILITY_PLAN.md`: quoted from the files.
  - Decision numbers: D36 is taken by the idempotency retention decision (`ASSURANCE_DECISIONS.md` line 770), so the draft is D41.
- [ ] Package names match `packages/*/package.json`. Not checked: no package names were written in this change.
- [ ] Commands match `package.json` scripts. Not applicable: no commands were written.
- [ ] Workflow names match `.github/workflows/`. Not applicable.
- [x] Any policy, exit criterion or acceptance principle change has an owner decision recorded. None changed. D41 is a proposal and is not recorded as a decision.
- [x] Earlier results entries were not rewritten.
- [ ] `npx prettier --check` passes on the changed files. **Not run.** No local `prettier` binary is installed in the working tree.

## Tests

- **Not run.** This change is documentation only. The frozen-core test (`tests/assurance/frozen-core.test.ts`) and the unit suites were not run.

## Not verified

- The claim that the Python verifier behaves like the TypeScript verifier. It is taken from `VERIFIER-POLICY.md` section 1 and was not re-read in this change.
- Whether phase 1 is hybrid or Ed25519 only in production. That is an owner question (D41, owner decision 1). The code does not decide it.

## Open items

1. Owner decisions 1 to 6 in `docs/assurance/D37-DRAFT.md`.
2. Recorded the conflict between D32 rule 4 and `VERIFIER-POLICY.md` question 3 on phase 1. Not resolved.
3. Prettier check not run. Run it before the change is merged.
4. If the owner accepts D41, implementation is a separate change. It touches frozen files and needs owner review under `FROZEN_CORE.md`.
