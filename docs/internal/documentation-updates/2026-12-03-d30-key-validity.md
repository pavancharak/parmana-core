# Documentation update: D30 key validity windows and signed trust file

- **Date:** 2026-12-03
- **Trigger:** "Document completely", after the implementation of D30 phases 1, 1b, 2 and trust file signing
- **Commit:** code `4cc7fb5` (signed trust file); manifest `5740dd4`; phase 2 `02db098`; phase 1b `587d715`; phase 1 `5e1eb74`. This documentation commit follows `4cc7fb5`.
- **Branch:** `claude/crypto-agility-proposal` (in `pavancharak/parmana-core`)

## Documents checked

| Document                                             | Changed | Reason                                                                                                                                  |
| ---------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`                     | no      | No policy, exit criterion or acceptance principle changed.                                                                              |
| `docs/ASSURANCE_TESTING_STANDARD.md`                 | no      | Standard requirements and mappings unchanged.                                                                                           |
| `docs/ASSURANCE_RESULTS.md`                          | no      | No assurance run was performed. Unit and frozen-core test results are recorded in this checklist, not the results log.                  |
| `docs/ASSURANCE_DECISIONS.md`                        | yes     | D30 section and table row added. D28 row added to the table, which had omitted it.                                                      |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`                 | no      | Plan phases and rules unchanged.                                                                                                        |
| `CLAUDE.md`                                          | no      | Rules unchanged.                                                                                                                        |
| `docs/assurance/D30-DRAFT.md`                        | yes     | Marked superseded by the D30 entry.                                                                                                     |
| `docs/assurance/OPEN_ITEMS.md`                       | yes     | Three open items added (AUTH-MIG, D30-KEY-OPS, D30-VER).                                                                                |
| `docs/assurance/COVERAGE_REGISTER.md`                | yes     | Claim row added for retired algorithms and windows, with what is not covered.                                                           |
| `docs/assurance/frozen-core.manifest.json`           | no      | Already regenerated in `5740dd4`. Not changed here.                                                                                     |
| `docs/site/cryptography/overview.mdx`                | yes     | "No algorithm migration path yet" replaced with the current behaviour and its limits.                                                   |
| `docs/site/self-hosted/configuration.mdx`            | yes     | `PARMANA_KEY_VALIDITY_PUBLIC_KEY_FILE` added to the variable table.                                                                     |
| `docs/site/guides/choose-a-signature-provider.mdx`   | yes     | Migration bullet corrected: trust records yes, authorization envelopes no.                                                              |
| `docs/site/roadmap.mdx`                              | yes     | Migration row corrected to the same scope.                                                                                              |
| `docs/developer-portal/security/key-management.md`   | yes     | Key validity windows section, signing procedure, failure modes. Corrected the "server does not check the trust file" line.              |
| `CHANGELOG.md`                                       | yes     | Phase 2 entry and the signed-file entry.                                                                                                |
| `docs/site/handbook/03-cryptography.mdx`             | no      | Its "no signature-algorithm migration" statement is about `KmsSigner`, which still accepts only Ed25519. Still accurate.                |
| `docs/site/reference/crypto.mdx`                     | yes     | `verifyExecutionTrustRecordOffline` signature and the `keyValidity` option (D30) documented.                                            |
| `docs/site/handbook/18-independent-verification.mdx` | yes     | The hash-algorithm sentence said the algorithm was not recorded. D28 records `hashAlgorithm`. Corrected. Added the `keyValidity` rules. |
| `parmana-verifier` `docs/OPERATING-MODES.md`         | no      | Different repository. See open items.                                                                                                   |

## Checks

- [x] Each factual claim in the changed documents was checked against the code. The `openssl` signing procedure was run here: a key was generated, `key-validity.json` was signed with `openssl pkeyutl -sign -rawin`, and `KeyValidityStore.load` accepted the resulting 64-byte `.sig` (test run, one passed, then removed).
- [x] The downgrade guard, validity windows, and `validUntil` exclusive rule in the docs match `KeyValidityStore.ts`, `VerificationCrypto.ts`, and `OfflineVerifier.ts`.
- [x] Package names match `packages/*/package.json` (`@parmana/shared`, `packages/crypto`).
- [x] Commands match `package.json` scripts: `npm run build:packages` exists.
- [x] `npx prettier --check` passes on all changed documents (`All matched files use Prettier code style!`).
- [x] Earlier entries were not rewritten. The D28 section is unchanged. Its "still to do" note on `overview.mdx` is closed by the D30 effects table, not by editing D28.
- [x] Policy, exit criteria, acceptance principles: not changed. The D30 entry says so.
- [ ] Workflow names: not applicable, no workflow changed.

## Tests run for this change

- `npx vitest run packages/crypto`: **55 files passed, 1 skipped; 451 tests passed, 1 skipped.** Observed at `4cc7fb5`.
- `tests/assurance/frozen-core.test.ts`: **4 of 4 passed.** Observed after the documentation edits, with the regenerated manifest from `5740dd4`.
- The offline key-validity tests (9) and the signing tests (6) are in the crypto suite above.

## Not verified

- The `/cryptography/overview` and `/roadmap` links are assumed from the existing site routes (the guide already links `/roadmap`). The docs site was not built.
- The `parmana-verifier` documentation (`docs/OPERATING-MODES.md`, the trust file description) was not changed. It is in another repository and needs its own branch.
- The server does not enforce where the pinned public key is kept. The documentation says to keep the signing key off the server. This is a procedure, not a check.

## Open items

1. `AUTH-MIG`: authorization envelope migration. `AuthorizationVerifier` still uses one configured primary.
2. `D30-KEY-OPS`: operator procedure and custody of the signing key and the pinned public key.
3. `D30-VER`: done and approved by the owner. The standalone verifier's trust file is signed (`parmana-verifier` `69bb239`), and the verifier applies the downgrade guard (`321d657`). Not merged.
4. The owner approved the server trust-file signing change (`4cc7fb5`) on 2026-12-04, merged in #882. Phase 2 was approved earlier.
5. Pull requests, open against `main`, not merged: parmana-core [#882](https://github.com/pavancharak/parmana-core/pull/882) (branch `claude/crypto-agility-proposal`) and parmana-verifier [#49](https://github.com/pavancharak/parmana-verifier/pull/49) (branch `claude/d30-algorithm-allowlist`). Remote CI for both was not checked in this update.

## Update after the verifier change

- `parmana-verifier` `README.md`: the Windows examples now pass `--unsigned-trust`, because the vector trust file is unsigned. Trust-file signing section added.
- `parmana-verifier` `examples/06-command-line.mjs`: it previously ran the CLI without `--unsigned-trust`, which exits 2 now. It now signs a throwaway trust file and passes `--trust-anchor`, and it checks the refusal of an unsigned file. `npm run examples` passes (9 of 9 examples, exit 0, observed on 2026-12-03).
- `parmana-verifier` `docs/REMAINING-WORK.md` and `docs/SECURITY-REVIEW.md`: trust-file signing and the downgrade guard are recorded, and the stale points 2 and 3 of the security review are noted.
- This core checklist's "Not verified" item about the verifier is now superseded by the verifier pull request above.
