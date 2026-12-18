# Documentation update: record of the governance, verifier and examples work

- **Date:** 2026-12-18
- **Trigger:** "document all" (owner request)
- **Commit:** `6eb506e` (the commit that records this document is listed under "Commits" below)
- **Branch:** `claude/sweet-gates-i8a2wq` (pushed to origin)

## Commits on the branch

| Commit    | Change                                                                                                                                                                                                          |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `4882d0d` | Schema: define the properties the add-approver branch requires.                                                                                                                                                 |
| `cbb66bf` | Governance: archive retired policy versions under `governance/retired/`, so their approvals can be checked.                                                                                                     |
| `e4dcc4e` | Docs: governance work, results and open items GOV-1 to GOV-8.                                                                                                                                                   |
| `a0b31da` | Docs: developer portal sources renamed; `docs/portal` regenerated.                                                                                                                                              |
| `e7ca224` | Docs: remaining current documents, examples and OpenAPI samples renamed; GOV-9 added.                                                                                                                           |
| `9668c46` | Docs: dated correction to the earlier "not verified" statements.                                                                                                                                                |
| `b1ed133` | GOV-9: propose examples use `fixtures/policies/release-with-approval/1.3.0`; shipped-policy reads use `policies/release-with-approval/1.0.0`; `scripts/check-policy-paths.ts` added and run by `npm run check`. |
| `bc71efa` | OpenAPI bundle regenerated so code samples match the formatted examples.                                                                                                                                        |
| `7b7ee42` | GOV-7: the coverage-report test expects name order, which is what the code produces. The code is unchanged.                                                                                                     |
| `47891d7` | Guard: a live policy name is allowed at its live version only (`release-with-approval` 1.0.0). Other versions and retired names are still flagged.                                                              |
| `28f132c` | GOV-4: four Alignment tests are `it.fails`, pending a re-capture. Decision in `governance/decisions/2026-12-18-alignment-fixture-expected-failure.md`.                                                          |
| `dc0bce4` | Verifier: `approverKeyId` is signed when present (the server signs it since `9d0fda7`). Test added.                                                                                                             |
| `a886fb4` | Examples: `examples/shared/vendor-payment-transaction.json` renamed to `disbursement-transaction.json`, the name twelve tutorials read.                                                                         |
| `edd8c22` | Examples: the runner points at the existing tutorial 129 folder; examples 06 and 07 use the outcome status `completed`.                                                                                         |
| `a916537` | Ledger: 57 approvals exported from production (entries 56 and 57 added). `policy-log:verify` passes.                                                                                                            |
| `6eb506e` | GOV-9 closed: owner confirmed the 1.3.0 fixture as the demo version.                                                                                                                                            |

Earlier commits on the branch, `7de49bb`, `17e8b7a`, `ddc4dda` and `a7df701`, are the domain-agnostic core work recorded in the earlier entries.

## Documents checked

| Document                                                                | Changed                   | Reason                                                            |
| ----------------------------------------------------------------------- | ------------------------- | ----------------------------------------------------------------- |
| `docs/assurance/OPEN_ITEMS.md`                                          | yes                       | GOV-4, GOV-7 and GOV-9 status recorded.                           |
| `docs/ASSURANCE_RESULTS.md`                                             | yes                       | Dated entry appended (see that file). No earlier entry rewritten. |
| `governance/decisions/2026-12-18-alignment-fixture-expected-failure.md` | yes                       | New decision record, status accepted by the owner.                |
| `governance/policy-approvals.jsonl`                                     | yes                       | Entries 56 and 57 added from the production export.               |
| `docs/site/*`, `docs/site/openapi.bundled.yaml`, `llms-full.txt`        | yes                       | Stale policy paths corrected; generated files regenerated.        |
| `docs/developer-portal/*`, `docs/portal/*`                              | no change in this session | Regenerated earlier (`a0b31da`).                                  |
| `CLAUDE.md`                                                             | no                        | No change needed.                                                 |

## Checks

- [x] Full pre-push preflight on `6eb506e`: `npm run check` (typecheck, lint, format, Python models, policy paths, tests, build) and `npm run examples` both passed. Tests: 5323 passed, 6 expected fail, 1 skipped, 2 todo.
- [x] `npm run check:policy-paths`: 27 policy file paths resolve.
- [x] `npx vitest run typescript/test/Alignment.test.ts`: 13 passed, 4 expected fail.
- [x] `npx vitest run tests/architecture/live-policies-only-in-use.test.ts`: 2 passed.
- [x] `npx vitest run scripts/tests/policy-approval-log.test.ts scripts/tests/verify-governance-dir.test.ts`: 24 passed.
- [x] `policy-log:verify` on the owner's checkout after the export: "57 approvals. The log verifies: the chain is intact and every signature checks out."
- [x] `policy-log:verify` in this environment on the committed ledger: same result.
- [x] Prettier on the changed files.
- [ ] Earlier results entries were not rewritten. Corrections are dated notes.

## Not run

- Alignment fixture re-capture (GOV-4): needs a server running this code with the owner's signing key. Not run.
- Live ledger export from this environment: the reader credential is not available here. The export ran on the owner's machine only.
- `docs:samples` baseline on an unchanged tree: not run.
- Python SDK reference generator: `pydoc_markdown` is not installed in this environment.

## Problems found and how they were resolved

- Push blocked by the pre-push database check: local Postgres was stopped. Started with `service postgresql start`.
- Push blocked by a formatting check on an untracked file on the owner's checkout: moved out of the repository, not committed.
- Preflight failures: the Alignment fixtures predate the vocabulary rename (fixed by documentation of expected failures, pending re-capture); the coverage test expected the wrong order (fixed in the test); the guard flagged the live policy (fixed in the guard); the export's entries lacked `approverKeyId` (fixed in the verifier); twelve tutorials read a renamed file that was not renamed (fixed); example 06 and 07 used an old status (fixed).
- The reader password was pasted in chat more than once. Rotation is recorded as the owner's action.

## Open items

1. GOV-4: re-capture the Alignment fixtures from a server running this code with the owner's signing key. Then remove the four `it.fails` markers.
2. Rotate the reader password if the one pasted in chat is the current one.
3. The untracked files on the owner's checkout (`envelope.json`, `restore.tfplan`, `signed.txt`, `vercel-signer-trust.json`, logs) need review, and should not be committed (GOV-8).
4. `docs:samples` failures in `.mdx` files, and the remaining old names in dated records: owner decision (from the earlier entry).
