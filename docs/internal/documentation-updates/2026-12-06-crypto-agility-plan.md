# Documentation update: cryptographic agility plan

- **Date:** 2026-12-06
- **Trigger:** "update the docs on a branch" after the crypto agility review
- **Commit:** recorded in the commit that adds this file
- **Branch:** `claude/happy-mccarthy-lk2qbv`

## Documents checked

| Document                               | Changed | Reason                                                                                                                     |
| -------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`       | no      | No policy, exit criterion or acceptance principle changed.                                                                 |
| `docs/ASSURANCE_TESTING_STANDARD.md`   | no      | Standard not affected.                                                                                                     |
| `docs/ASSURANCE_RESULTS.md`            | no      | No test or check was run for this update.                                                                                  |
| `docs/ASSURANCE_DECISIONS.md`          | no      | No owner decision was made. D32 stays as recorded on 2026-12-05.                                                           |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`   | no      | Plan phases and rules did not change.                                                                                      |
| `CLAUDE.md`                            | no      | Rules did not change.                                                                                                      |
| `docs/CRYPTO_AGILITY_PLAN.md`          | yes     | Rewritten as the roadmap. Status, code checks, gaps, phases and open decisions added. Now defers to D32 where they differ. |
| `docs/assurance/D32-DRAFT.md`          | yes     | Dated status note added. The owner decision text is unchanged.                                                             |
| `docs/site/cryptography/overview.mdx`  | yes     | "Not yet covered" gains a KMS classical-only bullet.                                                                       |
| `docs/internal/documentation-updates/` | yes     | This record.                                                                                                               |

## Checks

- [x] Each factual claim was checked against the repository. Evidence:
  - Enabled algorithms: `packages/shared/src/config/CryptoAlgorithms.ts`, PR #901 in git history.
  - KMS refusals: `packages/api/src/bootstrap/assertSigningKeyMaterialConfigured.ts` lines around 44-51 and 179.
  - Production signing: `docs/assurance/OPEN_ITEMS.md` PROD-1.
  - CRYPTO-D1 record: `docs/internal/decisions/DECISION-CRYPTO-MODE-DEFAULT.md` exists.
  - D30 phases: `packages/crypto/src/KeyValidityStore.ts`, `OfflineVerifier.ts`.
- [ ] Package names match `packages/*/package.json`. Not re-checked in this update.
- [ ] Commands match `package.json` scripts. No commands were added.
- [ ] Workflow names match `.github/workflows/`. The Node 24 CI requirement is a proposal, not a claim about existing workflows. Not checked against the workflow files.
- [x] No policy, exit criterion or acceptance principle changed. No owner decision was needed for these edits.
- [x] Earlier results entries were not rewritten.
- [ ] `npx prettier --check` on the changed files: see the result recorded in the commit message or the report to the owner.

## Not verified

- Production signing mode: taken from OPEN_ITEMS PROD-1, which says it is an operator report. Not checked against the live deployment.
- Test-vector status for `ml-dsa-65` and `ed25519`: D32 says CI does not check for test vectors. Not re-checked.
- Customer and partner verifier support for ML-DSA-65: not known from the repository.

## Open items

1. Owner decision on the production path (KMS classical-only until phase 3, or local hybrid sooner). See `docs/CRYPTO_AGILITY_PLAN.md`.
2. Trusted timestamp source for D32 rule 5.
3. Whether D29 (authorization envelopes) is decided, which gates phase 2.
4. Check that CI runs the crypto tests on Node 24 and fails when they cannot run (phase 4).
