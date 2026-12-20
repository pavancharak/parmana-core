# Documentation update: crypto inventory, permanent fixes

- **Date:** 2026-12-11
- **Trigger:** Request for the best long-term fix of the open items in `docs/assurance/updates/2026-12-11-crypto-inventory-decisions.md`
- **Commit:** recorded in the commit that adds this file
- **Branch:** `claude/new-session-2pr3xt`

## Documents checked

| Document                                                          | Changed | Reason                                                                                                           |
| ----------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`                                  | no      | No plan status, phase exit criterion or principle changed.                                                       |
| `docs/ASSURANCE_TESTING_STANDARD.md`                              | no      | No standard requirement changed.                                                                                 |
| `docs/ASSURANCE_RESULTS.md`                                       | no      | No results entry was added. The checks are recorded here.                                                        |
| `docs/ASSURANCE_DECISIONS.md`                                     | no      | The decisions are recorded in `CRYPTO-INVENTORY.md`, section 8.8. Owner review is requested in the pull request. |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`                              | no      | No phase or rule changed.                                                                                        |
| `CLAUDE.md`                                                       | no      | No rule changed.                                                                                                 |
| `docs/internal/crypto/CRYPTO-INVENTORY.md`                        | yes     | Sections 8.1, 8.7, 8.8 and 8.9 rewritten to match the code.                                                      |
| `docs/assurance/updates/2026-12-11-crypto-inventory-decisions.md` | no      | Left as the record of the previous step. This record supersedes its open items.                                  |

## Changes to code and tests

- `packages/api/src/inbound/inboundSigners.ts` (new): the inbound decision signers, on the Ed25519 and ML-DSA-65 providers. A primary that is not Ed25519, or a secondary that is not ML-DSA-65, is refused.
- `packages/api/src/startServer.ts`: uses `inboundSignersFromKeys`. Its own raw `sign()` import is removed.
- `packages/api/src/inbound/bypassProbeFromEnv.ts`: signs through a provider chosen by key type. Any other key type is a configuration error.
- `packages/api/src/bootstrap/createGatewayKeyPair.ts`: refuses a gateway key that is not Ed25519.
- `tests/architecture/raw-signing-call-sites.test.ts`: the allowlist drops the two migrated files, from nine entries to seven. The reasons for the remaining seven now name the actual blocker.
- Tests added:
  - `packages/api/tests/unit/inbound/inboundSigners.test.ts`: 4 tests. Ed25519 output equals Node's own `sign()`. ML-DSA-65 output verifies. Both wrong-type refusals.
  - `packages/api/tests/unit/inbound/bypassProbeFromEnv.test.ts`: 1 test. An RSA probe key is refused.
  - `packages/api/tests/unit/bootstrap/gateway-key-pair-type.test.ts`: 2 tests. An Ed25519 gateway key loads. An RSA one is refused.

## Checks

- [x] Each factual claim was checked against the repository. The file and line are given in `CRYPTO-INVENTORY.md`, section 8.
- [x] `npm run build:packages` passes.
- [x] `npm run typecheck` passes.
- [x] `npx prettier --check` passes on every changed file.
- [x] Targeted runs: 32 tests passed (guard test, inbound, inbound-decisions routes), and 8 passed (gateway key pair, external-connector release). All are included in the full run below.
- [x] Execution-control, policy source-answer and external-connector release tests pass.
- [x] Full suite (`npx vitest run`): 517 test files passed, 47 skipped. 5,074 tests passed, 2 expected fail, 179 skipped, 2 todo. No failures.
- [x] Earlier results entries were not rewritten.

## Environment steps, not part of the change

- The local PostgreSQL 16 cluster was started, and the `parmana` role and database were used for the migration test, as in the previous record. The password was set per run and passed only in the environment.
- The TypeScript SDK was built for the SDK-docs tests, as in the previous record.

## Behaviour changes to note

- An operator who set `BYPASS_PROBE_SIGNING_KEY_PEM` to an RSA key now gets a configuration error. Before, the probe signed with it.
- A gateway key that is not Ed25519 now stops startup with an error that names the type.
- An inbound primary key that is not Ed25519, or a secondary that is not ML-DSA-65, now stops startup. Before, the mismatch appeared only when a decision was signed.

Signatures for supported key types are unchanged. The Ed25519 test checks equality with Node's output.

## Not verified

- The 179 skipped tests were not inspected one by one.
- The production key configuration was not checked. The behaviour changes above assume the production keys are Ed25519 and ML-DSA-65.
- The secrets provider behind `SecretsProviderBootstrap` was not read (section 8.7).

## Open items

Listed in `CRYPTO-INVENTORY.md`, section 8.9. Each needs an owner decision:

1. Production topology, for the in-memory session stores.
2. Whether the Doctor warning should fail in production.
3. The approver key algorithm (8.8 G).
4. The provider `verify()` semantics for `sourceAnswer.ts` and `KeyValidityStore.ts` (8.8 E).
5. Whether `@parmana/policy` may depend on `@parmana/crypto`.
6. How `GatewayAttestation.ts` can use a provider, given the synchronous interface and the frozen provider file.
7. The secrets provider and key storage paths.

## Dated note, 2026-12-11 (later)

Items 1, 2, 3, 5 and 6 of the list above were decided and implemented, as recorded in `docs/assurance/updates/2026-12-11-crypto-permanent-decisions.md`. Item 4 (provider `verify()` semantics) was not approved and is still open. Item 7 is still open. This record is not rewritten; its open-item list reflects the state at the time it was written.
