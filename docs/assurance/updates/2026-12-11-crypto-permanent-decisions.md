# Documentation update: crypto inventory, owner decisions and implementation

- **Date:** 2026-12-11
- **Trigger:** Owner instruction to go with recommendations 1, 2, 3, 5 and 6 of the open items in `docs/assurance/updates/2026-12-11-crypto-inventory-permanent-fixes.md`, then document. Item 4 was not approved and was not implemented.
- **Commit:** recorded in the commit that adds this file
- **Branch:** `claude/new-session-2pr3xt`

## Owner decisions

| Item | Decision (owner's instruction: "go with 1, 2, 3, 5 and 6 as you recommended")                               | Status                                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1    | Production topology: pin production to one instance now. A durable session store is a separate design task. | Done for the cap (infrastructure, owner to apply). Durable store not started. |
| 2    | Doctor in production: fail when there is no database CA.                                                    | Done (Doctor and boot gate). Non-production stays a warning.                  |
| 3    | Approver key algorithm: Ed25519 only.                                                                       | Done for approvals. Artifact v3 path still open (8.9 item 3).                 |
| 4    | Provider `verify()` semantics: the canonical-encoding change proposed in the callers.                       | **Not approved. Not implemented.** Still an owner decision.                   |
| 5    | Package graph: `@parmana/policy` depends on `@parmana/crypto`, so approvals can use providers.              | Done.                                                                         |
| 6    | `GatewayAttestation`: make the authenticator interface async, so it can use the Ed25519 provider.           | Done. Frozen provider files untouched (D8).                                   |

The decisions are recorded in `docs/internal/crypto/CRYPTO-INVENTORY.md`, section 8.8 (G and H are new; B, C, D and E were updated) and section 8.9. They are not policy, exit-criterion or principle changes, so `docs/ASSURANCE_DECISIONS.md` was not changed. Owner review is requested in the pull request.

## Documents checked

| Document                                                                              | Changed | Reason                                                                     |
| ------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`                                                      | no      | No plan status, phase exit criterion or principle changed.                 |
| `docs/ASSURANCE_TESTING_STANDARD.md`                                                  | no      | No standard requirement changed.                                           |
| `docs/ASSURANCE_RESULTS.md`                                                           | no      | No assurance run was requested. No results entry was added.                |
| `docs/ASSURANCE_DECISIONS.md`                                                         | no      | The decisions concern crypto inventory items, not plan policy (see above). |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`                                                  | no      | No phase or rule changed.                                                  |
| `CLAUDE.md`                                                                           | no      | No rule changed.                                                           |
| `docs/internal/crypto/CRYPTO-INVENTORY.md`                                            | yes     | Sections 8.1, 8.8 and 8.9 updated to match the code and the decisions.     |
| `docs/assurance/updates/2026-12-11-crypto-inventory-permanent-fixes.md`               | yes     | A dated note was added at the end. The body is unchanged.                  |
| `docs/assurance/updates/2026-12-11-crypto-inventory-decisions.md` and `...-phase1.md` | no      | Earlier records, left as they were.                                        |
| `docker/rds/README.md`                                                                | no      | Already describes the bundle, its hash and its refresh.                    |

## Changes to code

- `packages/policy/package.json`: adds `"@parmana/crypto": "6.0.4"` (item 5). No cycle: `@parmana/crypto` depends only on `@parmana/shared`.
- `packages/policy/src/v2/approvals.ts`: `signApproval` is async and signs with `Ed25519SignatureProvider` (item 5). The output is the same bytes as before (Ed25519 is deterministic). `verifyApproval` is unchanged and still verifies raw (item 4 not approved).
- `packages/execution-control/src/GatewayAttestation.ts`: `GatewayAttestationSigner.sign` and `verifyGatewayAttestationSignature` go through `Ed25519SignatureProvider` and are async (item 6).
- `packages/execution-control/src/types.ts`, `ConnectorAuthenticator.ts`, `SignedTokenConnectorAuthenticator.ts`: `authenticateGateway` and `authenticateGatewayForRequest` return `Promise<boolean>` (item 6).
- `packages/execution-control/src/ConnectorPolicy.ts`, `ExecutionControlService.ts`, `SessionCredentialExecutionControl.ts`: await the authenticator.
- `packages/execution-gateway/src/ExecutionGateway.ts`: awaits `mintGatewayAuthentication`, which may now return a Promise.
- `packages/api/src/bootstrap/createExecutionControl.ts`: async, because it mints the registration attestation. `createExecutionGateway.ts` awaits it.
- `packages/api/src/bootstrap/createApprovalIssuerRegistry.ts`, `codeApprovalIssuers.ts`, `packages/policy/src/v2/sourceAnswer.ts`: Ed25519-only messages and checks (item 3).
- `tests/architecture/raw-signing-call-sites.test.ts`: `GatewayAttestation.ts` removed from the allowlist. Its reason for `approvals.ts` and `sourceAnswer.ts` now names item 4 as the blocker.
- Earlier in this round (already described in the update records of this session): the Doctor and boot-gate CA requirement (item 2), `docker/rds/ap-south-1-bundle.pem` and the `Dockerfile` copy, and `infra/parmana-prod-api/main.tf` `max_size = 1` and `PARMANA_DATABASE_CA_FILE` (item 1 and 2).

Tests were updated to await the new async calls. Test files changed include the policy approval and evidence tests, the execution-control attestation tests, the API integration tests that use `createInspectableExecutionSystem` and the external connector release helper, and the four tutorials under `examples/tutorials` that sign attestations.

## Infrastructure to apply (owner)

- `infra/parmana-prod-api/main.tf`: `max_size` changes from 2 to 1. Apply with Terraform. Nothing in code enforces the cap.
- The RDS CA bundle is baked into the image through `Dockerfile` and `docker/rds/`. It takes effect on the next image build and deploy.
- App Runner must start with `PARMANA_DATABASE_CA_FILE` set. The Terraform in this change sets it. Without it, the API refuses to start in production (boot gate).

## Verification

Commands were run in the repository on `claude/new-session-2pr3xt`, in this container.

| Check      | Command                                                                                                                         | Result                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Build      | `npm run build:packages`                                                                                                        | Exit 0. 16 packages stamped.                                                                                   |
| Typecheck  | `npm run typecheck`                                                                                                             | No error lines in the output, after the example and test fixes.                                                |
| Format     | `npx prettier --check` on every changed file                                                                                    | All matched files use Prettier code style.                                                                     |
| Targeted   | `npx vitest run` on the architecture guard, the policy approval and evidence tests, and `packages/execution-control/tests/unit` | 38 files, 720 tests, all passed.                                                                               |
| Full suite | `npx vitest run` with `TEST_DATABASE_URL` set to the local PostgreSQL 16 in this container                                      | Test Files 518 passed, 47 skipped (565). Tests 5085 passed, 2 expected fail, 179 skipped, 2 todo. No failures. |

The full run includes the integration tests that need PostgreSQL. The database role password was set for the run with `ALTER ROLE` and was not written to any file.

Not run:

- `terraform validate` or `terraform plan` for `infra/parmana-prod-api`. The `max_size` and environment changes were not planned against AWS.
- A Docker image build with the new `COPY` line.
- A live connection to RDS with the CA bundle, so the bundle's chain has not been verified against the production database.

## Not changed

- Item 4: the provider `verify()` semantics. No code, test or allowlist change was made for it.
- The approval artifact v3 path (`packages/crypto/src/ApprovalArtifactCrypto.ts`). It still accepts ML-DSA-65 keys.
- The production `DATABASE_URL` (`infra/parmana-prod-database/main.tf:156`, `sslmode=require`).
- The production `KEY_PROVIDER` (`infra/parmana-prod-api/main.tf:267`, `local`). The inventory's description of production signing has not been changed, pending the owner's answer (8.9 item 8).

## Open items

1. Durable session store, the design that lets the instance cap rise above one (8.9 item 1).
2. Item 4: `verify()` semantics. Owner decision still needed (8.9 item 4).
3. Artifact v3 ML-DSA-65 path (8.9 item 3).
4. `sslmode=require` in the production `DATABASE_URL` against a CA that is now loaded (8.9 item 5).
5. `KEY_PROVIDER` discrepancy between the infrastructure and the inventory (8.9 item 8).
6. Secrets provider and key storage paths not traced (8.9 item 7).
