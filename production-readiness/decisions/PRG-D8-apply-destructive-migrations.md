# Decision: apply two destructive migrations to production, after the plan job's backup check

- **Reference:** PRG-D8
- **Status:** Accepted by the owner, 2026-11-29. Conditional: the apply job runs only after the plan job's backup check has passed and its dry run has been read.
- **Owner:** Pavan Charak
- **Runbook:** [docs/internal/runbooks/PRODUCTION-MIGRATIONS.md](../../docs/internal/runbooks/PRODUCTION-MIGRATIONS.md), section 8

## Owner's approval

The owner gave this approval in a message to Claude Code on 2026-11-29, worded as follows:

> I approve applying `drop_legacy_signature_from_execution_trust_records` and `drop_overrides_table` to production, after the plan job's backup check passes.

## Scope

This approval covers exactly these two migrations:

1. `supabase/migrations/20261121120000_drop_legacy_signature_from_execution_trust_records.sql`: drops the `signature_json` column from `execution_trust_records`.
2. `supabase/migrations/20261121130000_drop_overrides_table.sql`: drops the `overrides` table.

It does not cover any other migration. The other pending migrations are approved, or not, by the apply job's approval in GitHub, on the basis of the plan job's log.

## Facts the approval relies on

Checked against production on 2026-11-29 with read-only queries in the Supabase SQL Editor:

- `SELECT count(*) FROM execution_trust_records WHERE signature_json IS NOT NULL` returned **0**.
- `SELECT count(*) FROM overrides` returned **0**.

A backup of production was taken the same day: `parmana-prod-20261129-1620.dump`, 1,763,074 bytes, 957 table-of-contents entries, dumped from server version 17.6. It is kept on the owner's machine, outside the repository. The backup was checked with `pg_restore --list`, which reads its contents without restoring anything.

The migration headers say no code reads the legacy signature column, and that overrides are no longer part of the record format.

## Conditions before the apply job is approved

- [ ] The plan job's log shows `Backup verified` with a non-zero entry count.
- [ ] The dry run lists the same pending migrations as before, in the same order.
- [ ] The apply job is approved in GitHub by the owner, after the two checks above.

If any condition fails, do not approve the apply job. This decision does not authorise anything on its own.

## Risks the owner has accepted

- Dropping the `signature_json` column removes legacy signatures stored in existing trust records. The production check found no stored values (zero non-null rows), so no record loses data. Current records keep their signatures in `signatures_json`, which the migration does not touch.
- Dropping `overrides` removes the table and any rows it holds. The row count was zero.
- Recovery is from the backup above, into a scratch database first (runbook, section 7).
