# Documentation update: D34 production signing path

- **Date:** 2026-12-06
- **Trigger:** owner answer "best long term permanent fixx" to the question of which production signing path to adopt
- **Commit:** recorded in the commit that adds this file
- **Branch:** `claude/prod-hybrid-kms-decision`

## Documents checked

| Document                              | Changed | Reason                                                              |
| ------------------------------------- | ------- | ------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`      | no      | No policy, exit criterion or acceptance principle changed.          |
| `docs/ASSURANCE_TESTING_STANDARD.md`  | no      | Not affected.                                                       |
| `docs/ASSURANCE_RESULTS.md`           | no      | No test or check was run.                                           |
| `docs/ASSURANCE_DECISIONS.md`         | yes     | D34 appended with the owner's decision.                             |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`  | no      | Plan phases and rules did not change.                               |
| `CLAUDE.md`                           | no      | Rules did not change.                                               |
| `docs/assurance/OPEN_ITEMS.md`        | yes     | KM-1 and KMS-1 now point to D34. Verification still open.           |
| `docs/CRYPTO_AGILITY_PLAN.md`         | yes     | Open decision 1 resolved by D34. Phase 3 rewritten as the D34 path. |
| `docs/assurance/D32-DRAFT.md`         | yes     | Status note records the production path.                            |
| `docs/site/cryptography/overview.mdx` | no      | Its KMS bullet is still accurate: the refusal stays.                |

## Checks

- [x] Each factual claim was checked against the repository. Evidence:
  - `PARMANA_HYBRID_KMS` is off by default and gates hybrid with `aws-kms`: `packages/shared/src/config/Config.ts` around line 245, and `packages/shared/src/config/Doctor.ts` around line 423.
  - The primary signature is produced by the KMS signer only under that flag: `packages/crypto/src/VerificationCrypto.ts` around line 224.
  - KM-1, KMS-1, SM-1 and PROD-1 text: `docs/assurance/OPEN_ITEMS.md`.
- [ ] Package names and commands were not changed, so not re-checked.
- [x] No policy, exit criterion or acceptance principle changed. The owner decision is recorded as D34.
- [x] Earlier results entries were not rewritten.

## Not verified

- The Ed25519 primary signing through a real AWS KMS key (KMS-1): not run here. It needs an AWS sandbox account and a key.
- Secrets Manager denial of other principals and full API startup with the flag set (SM-1): not run here.
- Whether KMS supports ML-DSA-65 in the region and account: not checked. D34 does not depend on it.

## Open items

1. Real-KMS verification (KMS-1), then the decision on enabling `PARMANA_HYBRID_KMS` by default (KM-1).
2. Where production's secondary key is held, and whether production needs one now (PROD-1).
3. Retirement of key `2787acce…` (PROD-1).
4. Date for the production switch to `CRYPTO_MODE=hybrid`.
