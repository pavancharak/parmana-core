# Documentation update: align D32 rule 7 with D34

- **Date:** 2026-12-09
- **Trigger:** "update D32 rule 7 to match D34", then "have you document all"
- **Commit:** `6dab1716` (D32 rule 7), plus the commit that adds this checklist and the key-management change
- **Branch:** `claude/vitest-alias-docs-179681308432433`

## Documents checked

| Document                                           | Changed | Reason                                                                                                                                            |
| -------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/assurance/D32-DRAFT.md`                      | yes     | Rule 7 and line 78 changed to D34 (`6dab1716`).                                                                                                   |
| `docs/developer-portal/security/key-management.md` | yes     | Rule 7 says the KMS limit must be stated wherever KMS is documented. The page documented hybrid KMS but not the D34 split or the local-key limit. |
| `docs/assurance/OPEN_ITEMS.md`                     | no      | KM-1, KMS-1 and SM-1 already cite D34 and the Secrets Manager split.                                                                              |
| `docs/dev/ARCHITECTURE.md`, `company.md`           | no      | Say ML-DSA-65 is in the Node packages. They do not mention KMS, so the rule 7 statement does not apply.                                           |
| `docs/assurance/D30-DRAFT.md`, `D29-DRAFT.md`      | no      | Concern algorithm migration and validity windows, not KMS.                                                                                        |
| `docs/ASSURANCE_RESULTS.md`                        | no      | No test was run for this change. Results entries are not rewritten.                                                                               |
| `docs/ASSURANCE_TESTING_PLAN.md`                   | no      | No plan, score policy or exit criterion changed.                                                                                                  |
| `infra/parmana-prod-signing/README.md`             | no      | Already describes the ml-dsa-65 secret stack, consistent with D34.                                                                                |

## Checks

- [x] Each factual claim was checked against the repository. KMS refusal: `docs/assurance/D32-DRAFT.md` line 21 and `assertSigningKeyMaterialConfigured.ts`, as cited there. Secrets Manager secondary: `infra/parmana-prod-signing/README.md`.
- [ ] Package names match `packages/*/package.json`. Not applicable: no package names changed.
- [ ] Commands match `package.json` scripts. Not applicable: no commands changed.
- [ ] Workflow names match `.github/workflows/`. Not applicable.
- [x] Any policy, exit criterion or acceptance principle change has an owner decision recorded in `docs/ASSURANCE_DECISIONS.md`. D34 is recorded at line 676 of that file.
- [x] Earlier results entries were not rewritten.
- [x] `npx prettier --check` passes on `docs/developer-portal/security/key-management.md`.

## Not verified

- `docs/CRYPTO_AGILITY_PLAN.md`: `docs/ASSURANCE_DECISIONS.md` line 718 says its production gap and open decision 1 are marked resolved by D34. That file was not opened in this pass.
- The developer-portal page wording has not been reviewed by the owner.
- `docs/ASSURANCE_TESTING_OVERVIEW.md` and `docs/ASSURANCE_TESTING_STANDARD.md` were not checked for KMS statements. Reason: no search hit in the grep for rule 7 and ML-DSA terms.

## Open items

1. Real-KMS verification under KM-1 and KMS-1 before the refusal is lifted.
