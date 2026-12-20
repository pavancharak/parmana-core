# Documentation update: crypto inventory decisions and guard

- **Date:** 2026-12-11
- **Trigger:** Request to resolve the open items in `docs/assurance/updates/2026-12-11-crypto-inventory-phase1.md`, using the best long-term fix
- **Commit:** recorded in the commit that adds this file
- **Branch:** `claude/new-session-2pr3xt`

## Documents checked

| Document                                                       | Changed | Reason                                                                                                                                                                  |
| -------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`                               | no      | No plan status, phase exit criterion or principle changed.                                                                                                              |
| `docs/ASSURANCE_TESTING_STANDARD.md`                           | no      | No standard requirement changed.                                                                                                                                        |
| `docs/ASSURANCE_RESULTS.md`                                    | no      | No results entry was added. The checks below are recorded in this update record only, because this is a documentation and test change, not an assurance run.            |
| `docs/ASSURANCE_DECISIONS.md`                                  | no      | The decisions are recorded in `CRYPTO-INVENTORY.md`, section 8.8. They are not owner decisions D1 to D5 under that file. Owner review is requested in the pull request. |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`                           | no      | No phase or rule changed.                                                                                                                                               |
| `CLAUDE.md`                                                    | no      | No rule changed.                                                                                                                                                        |
| `docs/internal/crypto/CRYPTO-INVENTORY.md`                     | yes     | Section 8 rewritten with owners, traced findings and decisions 8.8 A to E. Open items in 8.9. The new `GatewayAttestation.ts` site is in 8.1.                           |
| `docs/assurance/updates/2026-12-11-crypto-inventory-phase1.md` | yes     | A dated note added at the end. The earlier record is otherwise unchanged.                                                                                               |

## Changes to code and tests

- `packages/shared/src/config/Doctor.ts`: `checkDatabaseUrl` warns when `sslmode=require` is used and no CA is set (decision 8.8 B). It passes `verify-full` without a CA, and it passes `require` when a CA is set.
- `packages/shared/tests/unit/doctor.test.ts`: three tests added for the new behaviour.
- `packages/execution-gateway/src/connector-runtime/InMemoryGatewaySessionAuthority.ts`: the comment is corrected. It said production used mTLS. The session ID is documented as an internal handle (decision 8.8 C). No behaviour changed.
- `tests/architecture/raw-signing-call-sites.test.ts`: new. It keeps the set of direct `sign()` and `verify()` call sites under `packages/*/src` equal to a nine-entry allowlist with a reason for each (decision 8.8 D).

## Checks

- [x] Each factual claim was checked against the repository. The file and line are given in `CRYPTO-INVENTORY.md`, section 8.
- [x] `npm run build:packages` passes.
- [x] `npm run typecheck` passes.
- [x] `npx prettier --check` passes on every changed file.
- [x] Doctor tests: 66 pass (63 before, plus 3 added).
- [x] Raw signing call-site test: 2 pass.
- [x] Guard fails on a new call site. Checked with a probe file in `packages/policy/src`, which was removed afterwards. The failure names the file.
- [x] Full suite (`npx vitest run`): 515 test files passed, 47 skipped. 5,067 tests passed, 2 expected fail, 179 skipped, 2 todo. No failures.
- [x] Earlier results entries were not rewritten.

## Environment steps, not part of the change

These were needed to run the full suite here. They changed the container, not the repository.

- The TypeScript SDK was built (`npm run build --workspace=typescript`). Without it, four SDK-docs tests failed with `typescript/dist/index.d.ts not found`.
- The local PostgreSQL 16 cluster was started. It had been stopped. A `parmana` role and a `parmana` database were created on it, for the migration test. The migration test runs in its own schema and drops only that schema. The role password was set for each run and passed only in the environment. It was not written to any file.

## Not verified

- The 179 skipped tests were not inspected one by one. They are skipped by their own conditions.
- Section 8.7 "not traced" items: createGatewayKeyPair key type, the secrets provider behind the approval-needed notifier, and the source-nonce replay checks.
- Production topology: whether the API runs as more than one instance. This decides whether the in-memory session stores are acceptable (8.8 C).
- The approver key algorithm (8.8 E) is not decided.

## Open items

1. Owner: confirm the production topology. If the API runs as more than one instance, the in-memory session stores need replacing before go-live.
2. Owner: confirm the Doctor warning (8.8 B). Decide whether production, which runs KMS with no CA, should fail rather than warn.
3. Owner: decide the approver key algorithm (8.8 E).
4. Trace the remaining "not traced" items in 8.7.
5. Plan: move each allowlisted raw `sign()` or `verify()` site behind a provider when it is next changed, and shrink the allowlist. Changes to provider files need owner review (decision D8, frozen-core manifest).
