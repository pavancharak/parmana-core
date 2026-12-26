# Documentation update: crypto agility open items, and the production key provider

> **Note (2026-12-26):** operator runbooks named in this record (`docs/internal/runbooks/<NAME>.md`) are no longer in this repository. They moved to the private `parmana-docs` repository, under `internal/runbooks/`. See `docs/internal/RUNBOOKS-MOVED.md`. The text below is unchanged.

- **Date:** 2026-12-19
- **Trigger:** Request to close the open crypto agility items. Closing them needs owner decisions or an AWS run, so this update records what is blocked and why, and drafts the work that does not need a decision.
- **Branch:** `claude/vigilant-euler-x04vcb`
- **Commit:** recorded in the commit that adds this file

## Documents checked

| Document                                         | Changed | Reason                                                                                                     |
| ------------------------------------------------ | ------- | ---------------------------------------------------------------------------------------------------------- |
| `docs/CRYPTO_AGILITY_PLAN.md`                    | no      | Phase status and exit criteria are not changed here. Only the owner closes a phase (D38 is the precedent). |
| `docs/ASSURANCE_DECISIONS.md`                    | no      | No owner decision was made.                                                                                |
| `docs/ASSURANCE_RESULTS.md`                      | no      | No assurance check was run.                                                                                |
| `docs/ASSURANCE_TESTING_PLAN.md`                 | no      | No plan status or exit criterion changed.                                                                  |
| `docs/internal/runbooks/DATABASE-CA-ROTATION.md` | yes     | New draft runbook for phase 6 (transport).                                                                 |
| `docs/internal/crypto/CRYPTO-INVENTORY.md`       | no      | Section 8.9 item 8 is still open. This record adds the analysis, and the owner decides.                    |
| `docs/assurance/updates/`                        | yes     | This record.                                                                                               |

## Phase status, as read on 2026-12-19

| Phase                      | Status            | What closes it                                                                                                                              | Who                                |
| -------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| 0. Reconcile documents     | Not closed        | Owner confirms D32 governs. The overview page cross-reference is not checked here.                                                          | Owner                              |
| 1. Inventory               | Not closed        | Trace the untraced items in 8.7 (secrets provider, `PARMANA_KEY_MATERIAL_JSON`). Finish the hash grep in 8.6. Resolve 8.9 item 8.           | Owner and engineering              |
| 2. Self-describing records | Not closed        | Owner decides whether version 1 authorizations are an accepted residual, or must be migrated.                                               | Owner                              |
| 3. KMS path (D34)          | Not closed        | A real AWS KMS run (KMS-1, SM-1, KM-1), then a decision entry.                                                                              | Owner, with an AWS sandbox account |
| 4. Migration tests         | Closed 2026-12-19 | D38.                                                                                                                                        | Owner                              |
| 5. Retirement and history  | Not closed        | Owner decides the trusted timestamp source, or records it as an open risk.                                                                  | Owner                              |
| 6. Transport               | Not closed        | Runbook now drafted (`docs/internal/runbooks/DATABASE-CA-ROTATION.md`). Owner review, then the exit check can be assessed. Also 8.9 item 5. | Owner                              |

## Phase 6: runbook drafted

The exit check in `docs/CRYPTO_AGILITY_PLAN.md` reads "Runbook exists". Before this change no runbook existed. The draft covers the RDS CA bundle, the openssl and Doctor checks, the deploy steps, and the failure table.

Facts used, all from the repository at `dfff36d`:

- `PARMANA_DATABASE_CA_FILE` is set in `infra/parmana-prod-api/main.tf:272`.
- The Dockerfile copies the bundle to `/etc/parmana/rds-ca.pem` (`Dockerfile:123`).
- The pool, the boot gate and the Doctor behave as described in the runbook (`PostgresPoolFactory.ts`, `assertDatabaseTlsConfigured.ts`, `Doctor.ts`).
- The four test files and `npm run doctor` referenced in the runbook exist.

Not verified:

- The runbook has not been run against a database. Section 3's openssl command has not been executed.
- The Dockerfile copy has not been confirmed in a built image.
- The Doctor and the pool do not check CA expiry. The runbook says so.

## Section 8.9 item 8: which key provider does production use?

The inventory says the owner must confirm this so section 4 can state it exactly. The repository gives two answers.

| Source                                              | What it says                                                                                                                              |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `infra/parmana-prod-api/main.tf:267`                | App Runner runtime sets `KEY_PROVIDER = "local"`, with `PARMANA_KEY_DIR = "./keys"` and `PARMANA_KEY_MATERIAL_JSON` from Secrets Manager. |
| `infra/parmana-prod-signing/README.md`              | The alias `alias/parmana-prod` was applied to production on 2026-11-13. The secret stack has not been applied.                            |
| `docs/assurance/OPEN_ITEMS.md`, PROD-1              | "Production publishes and signs with `alias/parmana-prod`", in `CRYPTO_MODE=single`. Operator-reported.                                   |
| `docs/CRYPTO_AGILITY_PLAN.md`, "Where things stand" | Production "signs through KMS (`alias/parmana-prod`)".                                                                                    |
| `docs/internal/runbooks/KEY-ROTATION.md`            | Refers to "Vercel env names". The API runtime in `main.tf` is App Runner, not Vercel.                                                     |

If the App Runner service runs with `KEY_PROVIDER=local`, the signing key is read from the local key directory or from `PARMANA_KEY_MATERIAL_JSON`, and KMS is not used for signing. That would contradict PROD-1 and the plan. If KMS is used, the `main.tf` value is stale, or production runs on another host that is not in this repository.

This record does not decide which is true. It is recorded as an open discrepancy, and it affects phase 1 (the inventory), CRYPTO-D1 (classical-only production), and phase 3 (the KMS path).

**Owner action:** confirm, from the running service, the value of `KEY_PROVIDER` and where the signing key is read from. Then either update `main.tf` or PROD-1, and state the answer in inventory section 4.

## Checks

- [x] Each file and line cited above was read in this session.
- [x] The four test files and `npm run doctor` named in the runbook exist (`package.json:65`).
- [ ] No test was run for this change. It is documentation only.
- [ ] Markdown formatting: not checked with `npx prettier --check`.
- [x] No earlier results entries were rewritten.

## Open items

1. Owner: confirm the production key provider (8.9 item 8). This blocks an accurate section 4.
2. Owner: review the DATABASE-CA-ROTATION runbook, set the rotation period, and decide whether an expired root should fail the Doctor.
3. Owner: decide whether the production `DATABASE_URL` should say `verify-full` (8.9 item 5).
4. Owner: decide the phase 2 residual for version 1 authorizations, and the phase 5 timestamp source.
5. Owner, with an AWS sandbox: the phase 3 real-KMS run (KMS-1, SM-1, KM-1).
6. Engineering: trace the 8.7 items, and finish the 8.6 hash grep.
