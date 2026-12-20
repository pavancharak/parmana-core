# Documentation update: TypeScript SDK offline intent check accepts ML-DSA-65

- **Date:** 2026-12-19
- **Trigger:** "Still open: the TypeScript SDK's offline intent verifier still accepts Ed25519 only"
- **Commit:** this commit. Code tested before it: see Checks.
- **Branch:** `ccr-56be3a77-ya84iu`

## What changed in code

- `typescript/src/crypto/offline-verifier.ts`: `verifyExecutionIntentOffline` accepts `ml-dsa-65` as well as `ed25519`, and dispatches on the algorithm the signature names. Each verifier still checks the key's own type, so a signature cannot be presented under a weaker label. The header comment now says so.

## Tests added

- `typescript/test/OfflineIntentAlgorithms.test.ts` (4): an ML-DSA-65 intent verifies with only the public key; an Ed25519 intent still verifies; an ML-DSA-65 intent with a changed field is refused; an ML-DSA-65 signature under an `ed25519` label is refused.

## Checks

- [x] Regression: with the committed `offline-verifier.ts`, the ML-DSA-65 positive test fails. With the fix, all four pass.
- [x] `npm run typecheck`: exit 0.
- [x] `vitest run typescript/test`: 254 passed, 4 expected fail.
- [x] Docs link check (`scripts/check-docs-changes.mjs origin/main`) run after the commit.

## Documentation changed

- `docs/site/build-book/07-verify-and-audit.mdx`: the Python sentence now says the Python verifier checks the ML-DSA-65 entry of a whole-record hybrid record, and its legacy and intent checks are Ed25519 only. The old sentence said Ed25519 only for every Python check.
- `docs/assurance/OPEN_ITEMS.md`: PY-INTENT row added for the Python intent check, which is still Ed25519 only.

## Not verified

- `docs/site/verification/verify-in-browser.mdx` says the record signature must be Ed25519. The browser tool's code was not read, so the page is unchanged.
- The Python intent check was not changed. It is Ed25519 only, and listed as PY-INTENT.
- `parmana-verifier` was not read or changed.
- CI on the new commit was not waited for in this session.

## Open items

1. Owner: decide whether the Python intent check should accept ML-DSA-65 (PY-INTENT). This is a code change.
2. Owner: check the browser verification page against the browser tool, then decide whether it should say ML-DSA-65.
3. Owner: give the go-ahead for offline approval checks in `parmana-verifier` (VERIFIER-APPROVAL).
4. Owner: approve PR #999 (a reviewer other than the last pusher).
