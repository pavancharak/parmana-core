# Documentation update: session record for 2026-12-21 (Parmana and QODIQA work)

- **Date:** 2026-12-21
- **Trigger:** "DOCUMENT ALL". A record of every change made in this session, with the checks that were run and the items still open.
- **Commit:** recorded in the commit that adds this file.
- **Branch:** `claude/quirky-ritchie-sxdy5c` (Parmana). The QODIQA work is on `claude/quirky-ritchie-sxdy5c` in `qodiqa/qodiqa-verify`, local only.

## Commits in this session

Parmana (`pavancharak/parmana-core`), in order. Each was pushed to `claude/quirky-ritchie-sxdy5c` unless marked local.

| Commit    | Subject                                                                | Issue | Status                                             |
| --------- | ---------------------------------------------------------------------- | ----- | -------------------------------------------------- |
| `70a2766` | Python offline verifier: key-validity parity with TypeScript           | #1034 | Pushed earlier. Closed with a comment.             |
| `5f18ff0` | P3 design: signed and witnessed checkpoints for the trust record log   | #1036 | Pushed. Design only, six owner decisions open.     |
| `18a9fa8` | P4 verdict layer: VALID, VALID_PARTIAL, INVALID in a reporting wrapper | #1037 | Pushed. Frozen core unchanged.                     |
| `064a4e4` | Provision the local test database without Docker                       | none  | Pushed. Unblocks pre-push on hosts without Docker. |
| `937ff50` | Repoint 18 broken internal links in the audit folder                   | #992  | Pushed. Zero broken internal links remain.         |
| `17d051c` | Remove `sqlite` from `StorageProviderType`                             | #989  | Pushed.                                            |
| `5f5bbaf` | Support Python 3.10 and test it in CI                                  | #990  | Pushed.                                            |
| `110cc16` | Remove stale "(to be written)" from the crm:read mapping heading       | #993  | Pushed.                                            |

Each commit carries a `Signed-off-by` line and a `gpgsig` header. Signature verification could not be run in this container: `git log %G?` reports `N` for all of them, because no `gpg.ssh.allowedSignersFile` is configured. The signing key file `/home/claude/.ssh/commit_signing_key.pub` is empty. Signing goes through the environment signer (`/tmp/code-sign`) and only happens when `-S` is passed.

The P4 and P1 commits were re-signed on this branch. `18a9fa8` and `064a4e4` replaced `62a9ff3` and `6cde6ce` by a force-push with lease, approved by the user. The old commits are recoverable from the reflog.

QODIQA (`qodiqa/qodiqa-verify`), local only:

| Commit    | Subject                                                                      | Status                                                         |
| --------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `ead706f` | Anchored mode: take transparency and receipt keys only from the anchors repo | Not pushed. The repo is outside this session's authorized set. |

## Documents checked

| Document                                                                    | Changed | Reason                                                                                                                              |
| --------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `docs/audit/2026-11-11/claims/*.md` (16 files), `gaps/G-122.md`             | yes     | 18 relative links repointed to `docs/internal/` (#992). Link check over `docs/` reports zero broken internal links.                 |
| `docs/site/handbook/13-storage-layer.mdx`                                   | yes     | The `sqlite` row now says it is refused before startup (#989).                                                                      |
| `docs/site/reference/storage.mdx`                                           | yes     | Same correction for `sqlite` (#989).                                                                                                |
| `docs/dev/RUNNING.md`                                                       | yes     | Test database port corrected to 55432 to match `.env.test.example` and `docker-compose.yml`. Documents `scripts/local-postgres.sh`. |
| `docs/internal/reference/01-crm-read-policy.md`                             | yes     | Stale "(to be written)" removed from the mapping heading (#993). The mapping text was already written.                              |
| `docs/internal/designs/P3-execution-trust-checkpoints.md`                   | yes     | New design document (`5f18ff0`). Not a change to an existing claim.                                                                 |
| `docs/site/build-book/reference-sdk.mdx`                                    | yes     | Regenerated for the `key_validity` argument in P1 (`70a2766`). The build-book reference test passes.                                |
| `docs/ASSURANCE_RESULTS.md`                                                 | no      | No assurance run was requested or recorded. The checks below are development checks, not assurance results.                         |
| `docs/ASSURANCE_DECISIONS.md`                                               | no      | No owner decision was recorded. P2 (#1035) and P3 (#1036) are still waiting for one.                                                |
| `docs/ASSURANCE_TESTING_PLAN.md`, `STANDARD.md`, `OVERVIEW.md`, `CLAUDE.md` | no      | No plan, standard, exit criterion or rule changed.                                                                                  |
| `docs/assurance/OPEN_ITEMS.md`, `COVERAGE_REGISTER.md`                      | no      | Not updated. The open items listed below are not yet entered there.                                                                 |

Files changed in the code, with no separate document:

- `packages/crypto/src/OfflineVerdict.ts`, `packages/crypto/src/index.ts`, `packages/crypto/tests/unit/offline-verdict.test.ts` (P4)
- `python/parmana/crypto/offline_verdict.py`, `python/parmana/crypto/__init__.py`, `python/tests/test_offline_key_validity.py` (P4)
- `python/parmana/crypto/offline_verifier.py`, `python/tests/test_offline_key_validity.py` (P1)
- `scripts/local-postgres.sh` (new), `scripts/db-check.mjs` (test database)
- `packages/storage/src/StorageConfiguration.ts`, `packages/storage/src/StorageFactory.ts`, `packages/storage/tests/unit/storage-factory.test.ts` (#989)
- `python/**` (16 files, `datetime.UTC` replaced by `timezone.utc`), `.github/workflows/python-sdk.yml` (#990)

Frozen core: `packages/crypto/src/OfflineVerifier.ts` is unchanged from HEAD in every commit listed above (D8).

## Checks

Only outputs that were observed are recorded here.

- [x] Parmana TypeScript crypto unit tests with the build-book reference and frozen-core guards: 70 files, 543 tests passed (`npx vitest run packages/crypto/tests/unit tests/architecture/build-book-reference-up-to-date.test.ts tests/assurance/frozen-core.test.ts`).
- [x] Parmana storage and config validation tests: 4 files, 148 tests passed (`storage-factory`, `config-validation`, `doctor`).
- [x] Parmana Python offline key-validity tests: 13 passed (`python/tests/test_offline_key_validity.py`).
- [x] Parmana Python main suite on the development interpreter (Python 3.13): 218 passed, 4 xfailed, excluding `test_live_server_integration.py` (`python -m pytest tests -q --ignore=tests/test_live_server_integration.py`).
- [x] Parmana Python main suite on Python 3.10.20: 218 passed, 4 xfailed, same exclusion. This is the first time this suite has run on 3.10 in this session. It failed before the `datetime.UTC` fix, with 8 collection errors.
- [x] Parmana connector SDK tests on Python 3.10.20: 34 passed (`python-connector-sdk/tests`).
- [x] Ruff, black and mypy on the new Python files: clean.
- [x] `scripts/db-check.mjs`: database ready at `127.0.0.1:55432` with 79 migrations applied. A second run of `scripts/local-postgres.sh` changed nothing.
- [x] Pre-push preflight passed for each push listed above (the push exit code was 0).
- [x] QODIQA `npm test` (all checks), the independence check, and Python unittest 34 of 34 OK, all before the F-1 commit. Reproduction before the fix returned VALID for the forged witness. After the fix it returns INVALID.
- [x] Link check over `docs/` for relative `.md` and `.mdx` links: 0 broken after `937ff50`.
- [x] Git signature headers present (`gpgsig`) on the commits listed above.

## Not verified

- Signature cryptographically: no allowed-signers file is configured here, so `git verify-commit` cannot run.
- GitHub Actions CI on the Python 3.10 matrix entry: not run. The local 3.10 run is the only evidence.
- `test_live_server_integration.py`: excluded from every Python run.
- Full `npm run preflight` for the last three commits was not run separately. Each push ran the hook-level preflight, and the push exit code was 0.
- QODIQA F-1 fix pushed to `qodiqa/qodiqa-verify`: not possible from this session (repo outside the authorized set). Tests passed locally only.
- Parmana test database on a fresh container: `scripts/local-postgres.sh` was run in this container only. It needs PostgreSQL 16 server tools and a non-root OS user to run the server, and was not tested in a fresh container.

## Open items

1. **P2 (#1035):** make key validity on by default in both offline verifiers. The default and the opt-out flag name need an owner decision.
2. **P3 (#1036):** six owner decisions in the design document, section 8. Nothing is implemented.
3. **P5 (#1038):** no independent anchor for the verifying key set. Not started.
4. **P6 (#1039):** no chain continuity check between records. Not started.
5. **#991:** `funding.json` still has `TODO:` placeholders. The owner supplies the entity details.
6. **#993 remainder:** quoted evidence and the status tracker in `PENDING-2026-11-30.md` keep their TODO text on purpose, and the text beside each one explains it.
7. **About 100 other open issues** in `parmana-core`, mostly gap-register and design items (G-xx, P1 and P2 security). Most need an owner decision before code changes.
8. **QODIQA F-1:** commit `ead706f` is local only. Needs access to `qodiqa/qodiqa-verify`, or someone to push it. A private disclosure draft exists in the session scratchpad and has not been sent.
9. **Commit signing:** the signing key file is empty here. Verification needs an allowed-signers file. Signing needs `-S`, because `git commit-tree` ignores `commit.gpgsign`.
10. **Test database:** the script works here, but a fresh container needs PostgreSQL 16 tools and a non-root server user. This is not yet configured as an environment setup script.
