# Decision: apply two destructive migrations to production, after the plan job's backup check

- **Reference:** PRG-D8
- **Status:** Accepted by the owner, 2026-11-29. Applied, 2026-11-30 (UTC), by run `46287642810`, after the conditions below were met.
- **Owner:** Pavan Charak
- **Runbook:** operator runbook PRODUCTION-MIGRATIONS (private repository) (operator runbook PRODUCTION-MIGRATIONS, kept in the private repository), section 8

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

## Outcome

- **Plan job, run `46287642810`, attempt 1.** Preflight passed. The dry run listed the 11 pending migrations, including the two covered by this decision. The backup was verified: `production-backup-46287642810`, 957 table-of-contents entries by `pg_restore --list`, created 00:35:20 UTC, before any change.
- **Approvals.** The owner approved the `production.` environment twice in the run: once for the plan job, and once for the apply job, after the plan job's log was read.
- **Apply job, same attempt.** Applied the 11 migrations in filename order, including `20261121120000_drop_legacy_signature_from_execution_trust_records.sql` and `20261121130000_drop_overrides_table.sql`. The job finished without error.
- **Verification, attempt 2 (re-run).** The plan job's dry run printed "Remote database is up to date." The apply job printed the same. No changes were made.
- **Backup after the apply.** 938 table-of-contents entries. The difference from 957 is expected: the `overrides` table and its objects were dropped.
- **Not determined.** A banner on the first run said "There was a problem approving one of the gates." Both approvals and both jobs are recorded as successful. The cause is not known.
- **Not verified.** The daily drift check has not yet run against the updated database. It needs the read-only role and its secret.
