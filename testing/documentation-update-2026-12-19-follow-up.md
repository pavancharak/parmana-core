# Documentation update: follow-up to the approver rule record

- **Date:** 2026-12-19
- **Trigger:** "best long term permanent fix" in reply to the open items: stale approval wording, the Python verifier, parmana-verifier, and phase 4
- **Commit:** code tested at this commit's parent. The new unknown-key tests were run: 41 of 41 signed-record tests passed. The architecture, assurance and approval suites passed: 41 files and 833 tests.
- **Branch:** `ccr-56be3a77-ya84iu`

## Documents checked

| Document                                                                    | Changed | Reason                                                                                                                                   |
| --------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_DECISIONS.md`                                               | yes     | D38: phase 4 closed by owner decision (reply read as option 1).                                                                          |
| `docs/assurance/OPEN_ITEMS.md`                                              | yes     | CRYPTO-P4 closed. PY-APPROVAL row added.                                                                                                 |
| `docs/CRYPTO_AGILITY_PLAN.md`                                               | yes     | Phase 4 closed as of 19 December 2026 (D38). Phase table text unchanged.                                                                 |
| `docs/internal/CLAIMS.md`                                                   | yes     | Three current-state sentences on approval signatures: Ed25519 or ML-DSA-65 by the key's type; approver key generator default and option. |
| `docs/internal/CLAIMS-CHANGELOG.md`                                         | yes     | Dated entry recording the claim revision.                                                                                                |
| `docs/internal/VERIFICATION-GAPS.md`                                        | yes     | RED-1 row: Python ML-DSA-65 statement corrected. Dated 2026-09-27 passage given a dated correction.                                      |
| `docs/site/guides/verify-independently.mdx`                                 | yes     | Python offline verifier: Ed25519 and ML-DSA-65 for whole-record hybrid records; older SDK caveat.                                        |
| `docs/site/security/overview.mdx`                                           | yes     | Same correction for the Python verifier.                                                                                                 |
| `docs/internal/REMAINING-WORK.md`                                           | no      | Searched for approval algorithm wording: none. Its KMS and hybrid lines are still true.                                                  |
| `docs/pitch/CURRENT_GAPS.md`                                                | no      | Searched for approval algorithm wording: none. G-119 (production signs Ed25519) is still true.                                           |
| `docs/ASSURANCE_RESULTS.md`                                                 | no      | No assurance run was recorded (same rule as earlier records).                                                                            |
| `docs/ASSURANCE_TESTING_PLAN.md`, `STANDARD.md`, `OVERVIEW.md`, `CLAUDE.md` | no      | No plan, standard or rule changed beyond the phase 4 status recorded in D38.                                                             |

## Checks

- [x] Python: `tests/test_offline_verifier.py`, `test_offline_intent_verifier.py`, `test_whole_record_v3_offline.py`, `test_decoded_record_verifies.py` run with `python3 -m pytest`: 27 passed, 3 xfailed (GOV-4 fixture expectations, not ML-DSA).
- [x] The Python module imports `cryptography.hazmat.primitives.asymmetric.mldsa` on the installed `cryptography` 50.0.1.
- [x] Python `sign_approval` takes only Ed25519 keys (`python/parmana/crypto/approval.py`, line 138). No Python function verifies approvals (searched `python/parmana`).
- [x] `scripts/generate-approver-key.ts` accepts `--algorithm ed25519` (default) or `ml-dsa-65`; `scripts/sign-approval.ts` signs through `ApprovalArtifactSigner`, which picks the provider from the key type.
- [x] Unknown-key refusal is tested for each approval vector and each source-answer vector.
- [x] `npm run generate:llms-txt` run: `docs/site/llms.txt` unchanged.
- [x] Prettier run on the changed files.

## Not verified

- The module docstring of `offline_verifier.py` says `cryptography` 47.0.0 or later. `python/pyproject.toml` pins `cryptography>=48.0.0`. Which is right was not tested: only 50.0.1 was installed. This is open in VERIFICATION-GAPS.
- Older SDK releases' `cryptography` pins were not checked.
- Remaining "Ed25519 only" passages in the dated records were not changed, by design.
- `parmana-verifier` was not read or changed. The offline approval checks remain not built.

## Open items

1. Owner: decide the cryptography version pin for the Python verifier (47.0.0 in the docstring, 48.0.0 in `pyproject.toml`). Recommended: test with the lowest version that has `asymmetric.mldsa`, then set the docstring and the pin to match.
2. Owner: give the go-ahead for offline approval checks in `parmana-verifier` (VERIFIER-APPROVAL).
3. Owner: decide whether Python `sign_approval` should accept ML-DSA-65 keys (PY-APPROVAL). This is a code change, not a documentation one.
4. Owner: approve PR #999 (a reviewer other than the last pusher).
