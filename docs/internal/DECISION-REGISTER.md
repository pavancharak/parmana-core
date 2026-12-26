# Decision register

Every decision that gates a release, a migration or an architecture phase is listed here, with its status and the record that holds it. A decision that is only in chat or a PR comment is not decided. Record it, then add it to this table.

Status values: **proposed** (no decision), **accepted** (the owner accepted, with the date), **applied** (the change was made), **open follow-up** (accepted, with work still to do).

Review: each open item needs an owner review date. Until one is set, the review column says so, and an open item is not treated as settled.

## Readiness gate (production-readiness/decisions/)

| Record | Decision                                       | Status   | Date       | Owner note                                                                           |
| ------ | ---------------------------------------------- | -------- | ---------- | ------------------------------------------------------------------------------------ |
| PRG-D1 | Engine bootstrap                               | accepted | 2026-11-22 | Approved by Pavan Charak.                                                            |
| PRG-D2 | Pin and event scope                            | accepted | 2026-11-22 | Approved. The tag `prg-v1.0.0` it planned is now created (PRG-D7).                   |
| PRG-D3 | Licences from the installed tree               | recorded | 2026-11-22 | The record has no status line, so its approval is not stated here. Owner to confirm. |
| PRG-D4 | Dependency review from the merged pull request | accepted | 2026-11-29 | In effect with the pin move to `d626ca1` and later.                                  |
| PRG-D5 | Dependency review on the pull request head     | accepted | 2026-11-29 | In effect with the same pin move.                                                    |
| PRG-D6 | DCO exemption for Dependabot                   | accepted | 2026-11-29 | In effect with the pin move to `b33462e`.                                            |
| PRG-D7 | Engine release tags                            | accepted | 2026-11-29 | Tag `prg-v1.0.0` created on `b33462e`. Protection rule active.                       |
| PRG-D8 | Two destructive migrations                     | applied  | 2026-11-30 | Applied by run `46287642810`, after a verified backup.                               |

## Tenant isolation (docs/internal/rfcs/RFC-0032-decisions/)

| Record           | Decision                                       | Status                         | Date       | Owner note                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------- | ---------------------------------------------- | ------------------------------ | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RFC-0032 D1      | Tenant limits                                  | accepted (option 1)            | 2026-11-30 | **Open follow-up:** the p95 thresholds and target tenant count for the 1,000-tenant load test. Review: not yet set.                                                                                                                                                                                                                                                                    |
| RFC-0032 D2      | Default tenant id                              | accepted (option 1)            | 2026-11-30 | Backfill happens in phase 3.                                                                                                                                                                                                                                                                                                                                                           |
| RFC-0032 D3      | Deletion                                       | accepted (option 1)            | 2026-11-30 | Any future deletion needs its own RFC.                                                                                                                                                                                                                                                                                                                                                 |
| RFC-0032 D4      | Operator access                                | accepted (option 1)            | 2026-11-30 | Procedure approved as drafted (option 1, RFC-0032-D4-operator-read-procedure.md). Reads of tenant data follow it.                                                                                                                                                                                                                                                                      |
| RFC-0032 D5      | Existing multi-organisation deployments        | accepted (option 1), confirmed | 2026-11-30 | Confirmed: none exists. Phase 3 not blocked.                                                                                                                                                                                                                                                                                                                                           |
| RFC-0032 D6      | Kill switch tables                             | accepted (option 1)            | 2026-11-30 | Option 1: suspension refuses new requests only. Accepted on the recommended default.                                                                                                                                                                                                                                                                                                   |
| RFC-0032 D7      | Rate limit counters                            | accepted (option 1)            | 2026-11-30 | Tenant column added in phase 4.                                                                                                                                                                                                                                                                                                                                                        |
| RFC-0032 D8      | Handbook download leads                        | accepted (delete)              | 2026-12-01 | Owner decision: the handbook download no longer collects email addresses (HANDBOOK-D1), so no retention period is needed and leads are not kept per tenant. The existing email rows are deleted by migration 20261202120000 only after the owner approves that migration in writing and a backup is verified (operator runbook PRODUCTION-MIGRATIONS (private repository), section 8). |
| RFC-0032 phase 3 | Start phase 3: tenant table and tenant columns | accepted                       | 2026-11-30 | Owner decision on 2026-11-30. Start after phase 2 (PR #857) is merged and applied. Gates migrations named `*tenant*` and storage files named `tenant*`.                                                                                                                                                                                                                                |

## Migrations and infrastructure

| Item                              | Status       | Date               | Owner note                                                                                     |
| --------------------------------- | ------------ | ------------------ | ---------------------------------------------------------------------------------------------- |
| Production migrations: 11 pending | applied      | 2026-11-30         | Run `46287642810`. Verified by a re-run: up to date.                                           |
| Production access token           | in use       | created 2026-11-29 | Expires **2027-02-27**. Rotation is due before then.                                           |
| Bypass probe route                | not covered  | —                  | No route named. Scheduled runs fail on purpose until one is. Open decision in BYPASS-PROBE.md. |
| Migration drift check             | not verified | —                  | Needs the read-only role and its password secret `SUPABASE_DB_READER_PASSWORD`.                |

## Signing (docs/internal/decisions/)

| Record    | Decision                                               | Status   | Date       | Owner note                                                                                                                                                                                                                                                                    |
| --------- | ------------------------------------------------------ | -------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CRYPTO-D1 | Default `CRYPTO_MODE` and the classical-only exception | proposed | 2026-12-01 | No owner decision. The owner said "hybrid is not ready." Default stays `single`. Doctor warns on `single` in production (implemented, commit pending). Negative tests added (commit pending). The exception register in the record is empty. **Review: not yet set (owner).** |

## Privacy (docs/internal/designs/SELF-HOSTED-DEPLOYMENT.md)

| Record      | Decision                                                | Status                         | Date       | Owner note                                                                                                                                                                                                                                                                                                          |
| ----------- | ------------------------------------------------------- | ------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HANDBOOK-D1 | Remove the email requirement from the handbook download | applied (code; commit pending) | 2026-12-01 | Owner decision. The download no longer asks for an email and records nothing. **Open:** whether to delete the existing rows in `handbook_download_leads`, which hold email addresses captured before this change. Deletion is destructive, so it needs an explicit owner decision. **Review: not yet set (owner).** |

## Open items, in order

1. D1: set the p95 thresholds and the target tenant count.
2. D6: decide whether suspension also stops execution.
3. D8: name the retention period for `handbook_download_leads`.
4. D4: write and approve the operator read procedure.
5. The access token rotation, before 2027-02-27.
6. The bypass probe route, when an owner names one.
7. The migration drift check's read-only role.

## G-5 validation (docs/dev/G5_DECISION_RECORD.md)

| Record | Decision                                  | Status             | Date                                                                                                              | Owner note                                                                                      |
| ------ | ----------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| G5-D1  | Independent reviewer for the G-5 evidence | decided 2026-12-26 | Owner adopted option 4: a standing roster of independent reviewers. No member is named yet, so G-5 stays Not met. |
| G5-D2  | G-5 plan date and target completion date  | proposed           | —                                                                                                                 | Owner to decide. Both dates are placeholders in the plan, and the exit criteria depend on them. |
