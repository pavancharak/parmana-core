# Runbook: backup and recovery drill (G8)

Purpose: prove the production database can be restored from a backup and that the restored data is usable.
Run this once per release cycle, before the owner record `backup-recovery-drill.json` is signed.

## Inputs

- The production Neon project and its latest restore point (point-in-time recovery window).
- A scratch branch name for the drill, for example `drill-<version>-<YYYY-MM-DD>`.
- Read-only credentials for checks. Use the reader role, never the owner role. Keep connection strings out of chat and out of logs.

## Steps

1. Note the production row counts for the tables that matter (decisions, execution records, nonces, release ledger). Save them as the baseline.
2. Create a scratch branch from production at the latest restore point. Do not write to the production branch.
3. Connect to the scratch branch with the reader role. Run the same row-count queries and compare with the baseline, allowing for rows written after the restore point.
4. Run the schema check: confirm the migration version recorded in the database matches the release.
5. Run one read-only query path the service uses, for example reading the latest release ledger entry, and confirm it returns data.
6. Delete the scratch branch once the results are saved.

## Evidence to save

Copy this block into `production-readiness/evidence/logs/backup-recovery-drill-<version>-<YYYY-MM-DD>.md`:

```
Release: <version>
Date (UTC): <YYYY-MM-DD HH:MM>
Operator: <name>
Restore point: <timestamp>
Scratch branch: <name>, deleted: <yes/no>
Row counts (baseline vs restored): <table: a vs b, ...>
Schema migration version: <value>
Read-only query result: <summary>
Problems found: <none, or describe>
```

## Pass criteria

The restore completes, row counts are within the expected difference, the schema version matches, and the read-only query returns data. A failed restore is a finding to fix, and the drill is rerun after the fix.
