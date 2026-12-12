# Documentation update: connector attestation, outcome check and idempotency keys

- **Date:** 2026-12-12
- **Trigger:** "document all", after the changes in `54ba6ec` and `d1d6137`
- **Commit:** `d1d6137` (documentation commit follows)
- **Branch:** `claude/new-session-7mmv96`

## Documents checked

| Document                                                 | Changed | Reason                                                                                   |
| -------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`                         | no      | No plan or phase status changed.                                                         |
| `docs/ASSURANCE_TESTING_STANDARD.md`                     | no      | No standard requirement changed.                                                         |
| `docs/ASSURANCE_RESULTS.md`                              | yes     | Entry for the runs made on 2026-12-12.                                                   |
| `docs/ASSURANCE_DECISIONS.md`                            | no      | No owner decision was made.                                                              |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`                     | no      | The plan's phases and rules did not change.                                              |
| `CLAUDE.md`                                              | no      | The rules did not change.                                                                |
| `CHANGELOG.md`                                           | yes     | Unreleased entries for the attestation fix and the Idempotency-Key change.               |
| `docs/site/security/overview.mdx`                        | yes     | Said provider idempotency keys were not used. They are now sent on HTTP connector calls. |
| `docs/site/integrations/connector-development-guide.mdx` | yes     | The registration example used the removed `gatewayAuthentication` field.                 |
| `docs/site/reference/execution-control.mdx`              | yes     | `SecureConnector.execute` takes the per-request attestation.                             |
| `docs/site/api-reference/idempotency-and-nonces.mdx`     | yes     | Outbound `Idempotency-Key` section added.                                                |
| `docs/internal/connectors/BUILDING_A_CONNECTOR.md`       | yes     | Registration example updated and an outcome-settlement checklist item added.             |
| `docs/internal/VERIFICATION-GAPS.md`                     | yes     | G-125 dated update; new G-176 for the attestation expiry.                                |
| `docs/internal/indexes/verification-gaps-index.md`       | yes     | Index row for G-176.                                                                     |
| `docs/audit/2026-11-11/gaps/G-125.md`                    | yes     | Dated update section.                                                                    |
| `docs/internal/designs/OUTCOME-RECONCILER.md`            | yes     | Status section for 2026-12-12.                                                           |
| `docs/assurance/OPEN_ITEMS.md`                           | yes     | Three open items added to section 2 (G-125-3, G-125-E, G-125-N).                         |

## Checks

- [ ] Partly checked. The code references were checked against the files: `createExecutionControl.ts`, `createConnectorRegistry.ts`, `assertConnectorOutcomesSettled.ts`, `HttpConnector.ts`, `HttpExecutionSystem.ts`, `SecureConnector.ts`, `SessionCredentialSecureConnector.ts`. The prose was not re-verified line by line.
- [ ] Package names match `packages/*/package.json`. Not checked against the file.
- [x] Commands match `package.json` scripts (`build:packages`, `check`, `examples`), as used in the runs recorded in `docs/ASSURANCE_RESULTS.md`.
- [ ] Workflow names match `.github/workflows/`. Not checked: no workflow is named in the changed documents.
- [x] No policy, exit criterion or acceptance principle changed, so no owner decision is needed.
- [x] Earlier results entries were not rewritten. G-125 and the reconciler design received dated sections.
- [x] `npx prettier --check` passes on the changed files.

## Not verified

- Whether receivers of the connector `Idempotency-Key` honour it: not checked against any real provider.
- Whether the public site's generated copies (`docs/site/llms*.txt`, `openapi.bundled.yaml`) need regeneration: not checked.

## Open items

1. G-125-3: outcome resolvers, none registered.
2. G-125-E: external connectors and the `Idempotency-Key` header.
3. G-125-N: calls without a signed authorization send no key.
4. Bind the connector attestation check to the authorization id (`authenticateGatewayForRequest`).
