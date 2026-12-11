# Documentation update: crypto inventory, phase 1 additions

- **Date:** 2026-12-11
- **Trigger:** Request to draft the phase 1 inventory in `docs/CRYPTO_AGILITY_PLAN.md`
- **Commit:** recorded in the commit that adds this file
- **Branch:** `claude/new-session-2pr3xt`

## Documents checked

| Document                                   | Changed | Reason                                                                                                                                                                |
| ------------------------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`           | no      | No plan status or policy changed.                                                                                                                                     |
| `docs/ASSURANCE_TESTING_STANDARD.md`       | no      | No standard requirement changed.                                                                                                                                      |
| `docs/ASSURANCE_RESULTS.md`                | no      | No test or check was run. This is documentation only.                                                                                                                 |
| `docs/ASSURANCE_DECISIONS.md`              | no      | No owner decision was recorded. The owner column in the inventory is left for the owner.                                                                              |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`       | no      | No phase or rule changed.                                                                                                                                             |
| `CLAUDE.md`                                | no      | No rule changed.                                                                                                                                                      |
| `docs/internal/crypto/CRYPTO-INVENTORY.md` | yes     | Added section 8 (phase 1 additions). Added the inbound decision key row to section 4. Noted in section 2 that the 12 SHA-256 sites are only in `packages/crypto/src`. |

## Checks

- [x] Each factual claim was checked against the repository. The file and line are given in `CRYPTO-INVENTORY.md`, section 8.
- [ ] Package names match `packages/*/package.json`. Not checked in this update. The inventory names packages only as paths.
- [ ] Commands match `package.json` scripts. No commands are documented.
- [ ] Workflow names match `.github/workflows/`. No workflows are named.
- [x] Any policy, exit criterion or acceptance principle change has an owner decision recorded. None changed.
- [x] Earlier results entries were not rewritten.
- [x] `npx prettier --check` passes on the changed files (Prettier 3, from `package.json`).

## Not verified

- Items in `CRYPTO-INVENTORY.md` section 8.7 ("Not traced in this pass"): not checked.
- The owner of each entry: not assigned. The plan requires an owner for each entry, and the owner decides.

## Open items

1. Assign an owner to each row in `CRYPTO-INVENTORY.md`, section 8.
2. Decide whether the Doctor should warn when `sslmode=require` is used without a CA (section 8.3).
3. Review whether the gateway session ID in `InMemoryGatewaySessionAuthority.ts:20` is used as a credential (section 8.5).
4. Decide whether the raw `sign()` and `verify()` calls outside the provider classes (section 8.1) should move behind the provider interface, which the plan's rule 1 would require.
5. Trace the items listed in `CRYPTO-INVENTORY.md`, section 8.7.

## Dated note, 2026-12-11 (follow-up)

Open items 1 to 4 above were addressed in `docs/assurance/updates/2026-12-11-crypto-inventory-decisions.md`. Item 1 is answered: every row has an owner, pavancharak, per CODEOWNERS. Item 2 was decided: the Doctor warns and does not fail. Item 3 was decided: the session ID is not a credential, and the comment is corrected. Item 4 was decided: the raw calls are guarded, not moved yet. Item 5 is still open.
