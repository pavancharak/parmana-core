# Documentation update: Python intent verifier and browser verification page (2026-12-19)

## Change

- `python/parmana/crypto/offline_verifier.py`: `verify_execution_intent_offline` checks each intent against its key's own type, Ed25519 or ML-DSA-65. The algorithm comment was corrected.
- `python/tests/test_offline_intent_algorithms.py` (new, 4 tests); `python/tests/test_offline_intent_verifier.py` now uses `ecdsa-p256` as its unsupported-algorithm example.
- `docs/site/verification/verify-in-browser.mdx`: the browser page now says it checks the `ed25519` entry only and that the offline verifier checks a second ML-DSA-65 entry.
- Closes OPEN_ITEMS PY-INTENT.

## Documents updated

| Document                                                                                                  | Change                                                                             |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `docs/site/build-book/07-verify-and-audit.mdx`                                                            | Python intent check accepts Ed25519 and ML-DSA-65.                                 |
| `docs/site/guides/verify-independently.mdx`                                                               | Python intent sentence and troubleshoot note corrected (two places).               |
| `docs/site/security/overview.mdx`                                                                         | Python intent check accepts ML-DSA-65.                                             |
| `docs/site/changelog.mdx`                                                                                 | Entry under 2026-12-19 (unreleased).                                               |
| `docs/site/verification/verify-in-browser.mdx`                                                            | Signature row describes the ed25519-only check.                                    |
| `docs/assurance/OPEN_ITEMS.md`                                                                            | PY-INTENT marked closed.                                                           |
| `docs/site/sdks/reference/python/crypto/offline_verifier.mdx`, `docs/site/llms-full.txt`, `docs/portal/*` | Regenerated (`generate:python-sdk-reference`, `docs:portal`, `generate:llms-txt`). |

Correction: earlier wording said the Python record verifier's "legacy single-signature check" is Ed25519 only. The Python record verifier accepts only schema version 3 with a `signatures` array, so that claim was removed from the docs touched here. `docs/site/security/overview.mdx` still mentions the "legacy Ed25519 signature" field in its record description; that wording was not reviewed in this change.

## Checks

- `ruff check .` (python/): All checks passed.
- `ruff format --check` on the three changed Python files: already formatted.
- `pytest` on `test_offline_intent_algorithms.py`, `test_offline_intent_verifier.py`, `test_offline_verifier.py`, `test_sign_approval.py`: 30 passed, 3 xfailed (GOV-4).
- `npx vitest run tests/architecture tests/assurance`: 29 files, 639 tests passed.
- `node scripts/check-docs-changes.mjs origin/main`: 0 problems in added Markdown lines.
- Generators reported a pre-existing pydoc cross-reference warning (2 unresolved references, `sign_policy_change_step_up` and `sign_approval`). Not changed here.
- Not run: the browser page's Web Crypto support for ML-DSA-65 (not verified; the page does not check ML-DSA-65).
