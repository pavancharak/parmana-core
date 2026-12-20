# Documentation update: D41 owner decision, phase 1 hybrid from the first record

- **Date:** 2026-12-11
- **Trigger:** owner reply, "Agreed, make phase 1 hybrid from the first record", to the recommendation in this session.
- **Commit:** recorded in the commit that adds this file.
- **Branch:** `claude/new-session-k7el7k`. Documentation only. No pull request is open.

## Documents checked

| Document                                                                   | Changed | Reason                                                                                         |
| -------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_DECISIONS.md`                                              | yes     | D41 added to the summary table and recorded as decided in part, with a section.                |
| `docs/internal/designs/VERIFIER-POLICY.md`                                 | yes     | Status line, phase 1 row, section 4 "Existing records" and question 3 updated to the decision. |
| `docs/assurance/D37-DRAFT.md`                                              | yes     | Status and owner decision 1 marked decided. Decisions 2 to 6 stay open.                        |
| `docs/assurance/OPEN_ITEMS.md`                                             | yes     | D41-POLICY row: phase 1 decided, five decisions open.                                          |
| `docs/assurance/D32-DRAFT.md`                                              | no      | Rule 4 is the basis of the decision and already says hybrid from the first record. Unchanged.  |
| `docs/CRYPTO_AGILITY_PLAN.md`                                              | no      | Its pointer to D41 remains accurate. Phase and gap status unchanged.                           |
| `docs/ASSURANCE_TESTING_PLAN.md`, `docs/ASSURANCE_RESULTS.md`, `CLAUDE.md` | no      | No plan, phase, exit criterion or test result changed.                                         |
| `packages/`, `frozen-core.manifest.json`                                   | no      | No code changed. Code changes are not part of this decision.                                   |

## Checks

- [x] The decision is the owner's own words, recorded in the decision register.
- [x] Phase table, the existing-records paragraph and question 3 of `VERIFIER-POLICY.md` were re-read after editing, and the old Ed25519-only text is gone from them.
- [x] Earlier entries in the register were not rewritten.
- [ ] `npx prettier --check` passes on the changed files. **Not run.** No local `prettier` binary is installed.
- [ ] Links resolve. Checked by reading the paths; no link checker was run.

## Not changed by this decision, and why code is not changed

- The `CRYPTO_MODE` default is still `single` (`packages/shared/src/config/Config.ts`). Changing it to hybrid would change production signing.
- Under `KEY_PROVIDER=aws-kms`, `CRYPTO_MODE=hybrid` is refused (`packages/api/src/bootstrap/assertSigningKeyMaterialConfigured.ts`). Production signs through KMS, so making hybrid the default would stop production signing until KM-1 is recorded (D34).
- The ML-DSA-65 secondary key is not provisioned in production (PROD-1), so production cannot produce both signatures today.

Making phase 1 hybrid in the running code therefore needs a decision on how production gets its secondary key and when KM-1 is recorded. It is not a default change that can be made safely in one step.

## Tests

- **Not run.** Documentation only.

## Open items

1. Owner decisions 2 to 6 in `docs/assurance/D37-DRAFT.md`: stricter-phase results for older records, timestamp authority, policy key custody, who may change phases, and signed policy in CI.
2. How production obtains its ML-DSA-65 secondary key, and when KM-1 is recorded, before the code default can change (PROD-1, KM-1).
3. How existing classical-only records are judged under phase 1 (VERIFIER-POLICY section 4; D41 owner decision 2).
4. Prettier check not run. Run it before merging.
