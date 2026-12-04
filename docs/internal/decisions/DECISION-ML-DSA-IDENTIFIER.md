# Decision: long-term identifier for ML-DSA signatures and the permanent verification fixture

- **Reference:** CRYPTO-D2
- **Source:** `docs/internal/crypto/ML-DSA-65.md`; `packages/shared/src/config/CryptoAlgorithms.ts`; `packages/shared/src/config/ConfigValidation.ts` (alias table); `docs/internal/designs/VENDOR-CODE-MOVE-PLAN.md` (section 5, identifier policy); `python/tests/fixtures/server-signed-v3/`
- **Date recorded:** 2026-12-04
- **Owner:** Pavan Charak
- **Status:** approved by the owner on 2026-12-04, with the amendment below. Implemented in core (PR #883, open) and in the verifier (released as 6.0.0). The core change is not yet merged.

## Amendment (2026-12-04, owner): no existing records

The owner confirmed that no signed records exist in any environment. The verify-only legacy names (`dilithium3`, `dilithium5`) and the frozen legacy fixture in the options and recommendation above are therefore **not kept**. The rename is a straight rename with no permanent aliases, as the identifier policy in `VENDOR-CODE-MOVE-PLAN.md` section 5 requires.

What changed in the repository:

- `SignatureAlgorithms.DILITHIUM3` → `ML_DSA_65` (`"ml-dsa-65"`), and `DILITHIUM5` → `ML_DSA_87` (`"ml-dsa-87"`). The `ml-dsa-65` input alias is removed, since the canonical name is now the input.
- Offline verifiers (TypeScript and Python) accept `ml-dsa-65` only. The Python enum is regenerated from the TypeScript source and matches the generator output exactly.
- The committed v3 whole-record fixtures (`python/tests/fixtures/server-signed-v3/` and `typescript/test/fixtures/server-signed-v3/`) are regenerated with the new name. They are test data, not evidence, so there is no frozen legacy vector.
- Config, scripts, examples, `docker-compose.yml`, `.env.example` and `package.json` use the new name.

Not changed in this step:

- `infra/parmana-prod-signing/main.tf` and `infra/parmana-test-signing/main.tf` mention `dilithium3` only in a Secrets Manager description and a comment. They need an owner decision before the description changes, because it is deployed infrastructure.
- Documentation under `docs/` still describes `dilithium3` in many places. It is to be updated in a follow-up, so that this commit stays reviewable.
- `parmana-verifier` (outside this repository) must add `ml-dsa-65` before core issues it. Until that release, outside verifiers cannot read new records (gap G-121).
- `sphincs-plus` is renamed to `slh-dsa-sha2-128s` in the 2026-12-04 follow-up (see the status table).

Verification on Node 24 (OpenSSL 3.5 or later), run on this branch:

- `npm run build:packages` and the TypeScript SDK build: pass.
- Unit suites (`packages/crypto`, `packages/shared`, `packages/envelope-verifier`, the dilithium3 execution-gateway test): 684 passed, 1 skipped.
- Runtime, API, storage, execution-gateway and TypeScript suites: 1739 passed, 2 todo, across 243 files.
- Python suite: 213 passed.
- `npm run generate:python-models` regenerates the model file with no difference.

## Question

The signed algorithm identifier for ML-DSA-65 is `dilithium3`, and for ML-DSA-87 it is `dilithium5`. The standard names are `ml-dsa-65` and `ml-dsa-87` (FIPS 204). `ml-dsa-65` is only an input alias that resolves to `dilithium3`. What identifier should be permanent, and how should verification of historical evidence be kept permanent?

The repository has no issued ML-DSA records in production. The only committed signed records that carry the identifier are the test fixtures under `python/tests/fixtures/server-signed-v3/`, and the offline verifiers in TypeScript and Python.

## Options considered

1. **Keep `dilithium3` as the permanent identifier, with the `ml-dsa-65` input alias.** This is the state today. It is stable, but the signed name is a pre-standard name that a reader cannot match to FIPS 204 without a lookup. It also has no name for ML-DSA-87 apart from `dilithium5`, which is also pre-standard.
2. **Rename once to `ml-dsa-65` and `ml-dsa-87`, and keep `dilithium3` and `dilithium5` as permanent verify-only identifiers.** New records carry the standard names. Historical records continue to verify because verifiers keep the legacy names, and no record is ever re-signed.
3. **Rename once, with no legacy name anywhere.** Rejected. Any record that carries `dilithium3` would become unverifiable. That breaks the evidence guarantee for records already issued in any environment, and the committed fixtures would have to be regenerated.

## Recommendation

Option 2, under the identifier policy in `VENDOR-CODE-MOVE-PLAN.md` section 5 (rename once, through a versioned migration, with no permanent aliases for issuance).

The owner-facing clarification is that "no permanent aliases" applies to **issuance and input**, not to **verification of history**:

- **Issuance and input:** after the cutover, a record is signed only with `ml-dsa-65` or `ml-dsa-87`. The config alias `ml-dsa-65 → dilithium3` is removed at cutover, so a configuration cannot name the legacy identifier to sign.
- **Verification:** `dilithium3` and `dilithium5` are kept as verify-only legacy identifiers in the verifiers, permanently. They are listed in the signed policy history as accepted for records signed before the cutover, and nowhere else. Removing them would make historical evidence unverifiable, which contradicts the purpose of the record.
- **Policy:** the rename is made through a new signed verifier policy version (for example `ml-dsa-migration` 2.0.0), with the 1.x policy kept signed and verifiable. Each record is judged by the policy version in force at its signing time.

This is consistent with the owner's stated requirement that business authority remain verifiable as cryptographic names change.

## Permanent verification fixture

The fixtures are the permanent test of historical verification, so they must not be regenerated when names change.

1. **Freeze the existing `dilithium3` fixture.** `python/tests/fixtures/server-signed-v3/` is kept byte for byte as a legacy vector. A test asserts that it verifies under the verifiers, and the test is never updated to match new output.
2. **Add a new `ml-dsa-65` fixture at the cutover**, signed under the new policy version. The two fixtures are verified in the same test run.
3. **Record every fixture's SHA-256 and policy version** in the fixture's manifest, so a change to any fixture is visible in review.

`sphincs-plus` is out of scope here. Its parameter set (for example SLH-DSA-SHA2-128s) has not been chosen, so its name cannot be fixed yet.

## Exit criteria for the cutover

All of these must hold before the owner approves the rename.

1. The owner approves this decision, and the new policy version is signed through maker-checker.
2. Both the TypeScript and Python offline verifiers accept `ml-dsa-65`, `ml-dsa-87`, and the legacy `dilithium3` and `dilithium5` for verification only.
3. The frozen legacy fixture verifies under both verifiers, on Node 24 with OpenSSL 3.5 or later.
4. The external verifier (`parmana-verifier`) is updated and released before core starts issuing the new names. Core does not issue a new name that an outside verifier cannot read (see gap G-121 in `ML-DSA-65.md`).

## Owner decisions needed

1. Approve the rename to `ml-dsa-65` and `ml-dsa-87`, and the verify-only legacy names kept permanently.
2. Approve the policy version number and the cutover date.
3. Confirm the release order: external verifier first, then core.
4. Choose the `sphincs-plus` parameter set, in a separate decision.

## Implementation status (updated 2026-12-04)

| Item                                                              | State                                                                                                                                                                                                                                                               | Where                                                |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Core rename (code, tests, fixtures, config, scripts, live docs)   | Done on branch, PR #883 open                                                                                                                                                                                                                                        | `f6f3fff`, `fa0eddb` on `claude/festive-bohr-otoz4a` |
| Terraform descriptions (prod, test, README)                       | Done, text only                                                                                                                                                                                                                                                     | `fa0eddb`                                            |
| Verifier rename (TypeScript and Python, vectors, docs, changelog) | Done, merged to `main` as `4ed07a7` (PR #50)                                                                                                                                                                                                                        | `pavancharak/parmana-verifier`                       |
| Verifier release 6.0.0                                            | Done. GitHub release `verifier-v6.0.0` (release workflow green), npm `@parmana/verifier@6.0.0`, PyPI `parmana-verifier` 6.0.0. The published npm package verifies the regenerated core fixture and refuses a tampered copy. Merge commit `04ec9ae`, release PR #51. | `pavancharak/parmana-verifier`                       |
| Core rename PR                                                    | Open, PR #883 against `main`. Not yet merged. Core may issue `ml-dsa-65` once it is merged.                                                                                                                                                                         | `pavancharak/parmana-core`                           |
| `ml-dsa-87`                                                       | Name only, no implementation                                                                                                                                                                                                                                        | none                                                 |
| `sphincs-plus` → `slh-dsa-sha2-128s` (SLH-DSA-SHA2-128s)          | Renamed, no alias. Not implemented.                                                                                                                                                                                                                                 | core, this branch                                    |
| Python `cryptography` pin                                         | Done: core `>=48.0.0`, matching the verifier. 47 cannot sign ML-DSA-65.                                                                                                                                                                                             | `python/pyproject.toml`                              |
| Gitleaks `dilithium3-private\.key` allowlist entry                | Removed. No `ml-dsa-65-private\.key` entry added (INC-8).                                                                                                                                                                                                           | `.gitleaks.toml`                                     |

The full dependency inventory is in `docs/internal/crypto/CRYPTO-INVENTORY.md`.
