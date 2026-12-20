# Documentation update: Python pin, approval signing for ML-DSA-65, version 2 verification

- **Date:** 2026-12-19
- **Trigger:** "best long term permanent fix" in reply to the open items: the Python `cryptography` pin, Python approval signing, parmana-verifier, PR #999 review
- **Commit:** this commit. Code tested before it: see Checks.
- **Branch:** `ccr-56be3a77-ya84iu`

## What changed in code

- `python/parmana/crypto/approval.py`: `sign_approval` accepts ML-DSA-65 keys and labels the signature `ml-dsa-65`. Ed25519 is unchanged. Other key types are refused.
- `typescript/src/crypto/approval.ts`: `signApproval` does the same, with the signature type widened to `SignatureAlgorithm`.
- `packages/approval/src/ApprovalVerifier.ts`: a version 2 signature is checked with the provider for the algorithm it names, and must name the algorithm its key is registered for (the version 3 downgrade rule). Before, the server's configured provider decided, so an ML-DSA-65 approval failed on an Ed25519 server. The unused `signatureVerifier` field was removed.
- `python/parmana/crypto/offline_verifier.py`: the module docstring now says 48.0.0, which matches `pyproject.toml`.

## Tests added

- `packages/approval/tests/unit/ApprovalVerifier-v2-algorithm.test.ts` (4): an ML-DSA-65 approval verifies on an Ed25519-configured server; Ed25519 still verifies; an ML-DSA-65 signature under an Ed25519 registration is refused; a tampered ML-DSA-65 payload is refused.
- `python/tests/test_sign_approval.py`: ML-DSA-65 signing, the algorithm label, and the signature over the canonical payload.
- `typescript/test/SignApproval.test.ts`: ML-DSA-65 signing and verification.

## Checks

- [x] Cryptography pin. `cryptography` 47.0.0 has the `mldsa` class, but loading an ML-DSA-65 public key from PEM fails ("Unknown key type"). Under 47.0.0 two whole-record tests fail. Under 48.0.0 all 27 tests pass and 3 are expected failures (GOV-4). The floor is 48.0.0, and the docstring now says so.
- [x] Cross-language. A Python-signed ML-DSA-65 approval and a Python-signed Ed25519 approval both verified in the TypeScript `ApprovalVerifier`, with the server's configured provider set to the default.
- [x] Regression. With the committed `ApprovalVerifier.ts` restored (and the build rebuilt), the three ML-DSA-65 tests failed. With the fix, all four pass.
- [x] Python: `test_sign_approval.py`, `test_offline_verifier.py`, `test_offline_intent_verifier.py`, `test_whole_record_v3_offline.py`, `test_decoded_record_verifies.py`: 39 passed, 3 expected failures.
- [x] `npm run typecheck`: exit 0 after the TypeScript change.
- [x] `vitest run tests/architecture tests/assurance packages/approval`: 837 passed.
- [x] `vitest run packages/policy packages/crypto typescript/test`: 1,618 passed, 4 expected fail, 30 skipped. The skips were not re-checked in this run.
- [x] `npm run docs:portal`, `npm run generate:llms-txt` and `npm run generate:python-sdk-reference` run; their generated files are in the commit.
- [x] Docs link check (`scripts/check-docs-changes.mjs origin/main`) run after the commit.

## Not verified

- The TypeScript SDK's intent verifier (`typescript/src/crypto/offline-verifier.ts`, `SUPPORTED_ALGORITHMS = ed25519`) still accepts Ed25519 only. It was not changed in this round.
- The cross-language check used the server's default provider only. It was not run against an ML-DSA-65 configured server.
- Python has no approval verifier. Nothing here adds one.
- CI on the new commit was not waited for in this session.
- `parmana-verifier` was not read or changed.
- The PR #999 review was not requested or given; it is still blocked.

## Open items

1. Owner: give the go-ahead for offline approval checks in `parmana-verifier` (VERIFIER-APPROVAL). I will not change that repository without it.
2. Owner: approve PR #999 (a reviewer other than the last pusher).
3. Owner: decide whether the TypeScript SDK's offline intent verifier should accept ML-DSA-65 (not part of the approval path).
