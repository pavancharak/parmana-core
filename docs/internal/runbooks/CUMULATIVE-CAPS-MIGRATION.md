# Runbook: apply the cumulative-cap migrations to a live database

**Status:** DRAFT, 2026-12-07. Not yet rehearsed on staging. Not yet approved.
**Owner:** [name, to be assigned]. **Approver:** [name, to be assigned].
**Scope:** two migrations that add the cumulative totals table for authority grant caps (gap 3).

## 1. What changes in the database

| Migration                                                                      | Effect                                                                                                                                    | Lock and size                                                                                                                                    |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `supabase/migrations/20261207120000_add_authority_grant_cumulative_totals.sql` | Creates `authority_grant_cumulative_totals` (grant_id, path, total, primary key). Enables row level security with no policies.            | `CREATE TABLE`. New table, no existing data. No lock on other tables.                                                                            |
| `supabase/migrations/20261208120000_add_cumulative_window_key.sql`             | Adds `window_key` (NOT NULL, default `'grant'`, then the default is dropped). Replaces the primary key with (grant_id, path, window_key). | Takes an `ACCESS EXCLUSIVE` lock on the new table only. The table is empty until a grant with `cumulativeMax` is approved, so the lock is brief. |

Neither migration touches the existing tables (`authority_grants`, `authority_grant_changes`, `business_transactions`, and so on).

Nothing reads or writes the new table until the API version that contains the cumulative-cap code is running **and** a grant with a `cumulativeMax` limit has been approved. Until then the table stays empty.

## 2. Before you start

1. **Confirm the migration set.** From a checkout of the release commit (`2541724` or later on `claude/new-session-1m4iul`, or the merged `main` commit once it exists):
   ```bash
   npm run db:migrate -- status
   ```
   The first line names the database and whether the command writes. Read it: it must be the database you intend.
2. **List what `apply` would run.** Only the two migrations above should be pending. If other files are pending, stop. Each pending file will run, so decide on each one with its own change record before going on.
   ```bash
   npm run db:migrate -- apply --dry-run
   ```
   The list should name `20261207120000_add_authority_grant_cumulative_totals.sql` and `20261208120000_add_cumulative_window_key.sql`, and nothing else. Read the exact output on the day; this draft does not quote it.
3. **Take a backup or snapshot** of the production database, and record its identifier here: `[snapshot id]`.
4. **Rehearse on staging first.** Restore the latest production snapshot to staging, run steps 2 and 3 there, then run section 4. Record the result in section 7.
5. **Freeze grant changes** for the window of the change. Do not approve a grant with `cumulativeMax` during the change, because its first decision writes to the new table.

## 3. Do not do this

- **Do not run `scripts/apply-all-migrations.sql` on this database.** It is for an empty database only. It re-runs every migration, and some of them fail on rows written since.
- **Do not run the integration tests against production.** `packages/storage/tests/integration/postgres-cumulative-ledger.integration.test.ts` writes rows under fresh grant identifiers and never deletes them. Run it only against staging, with `TEST_DATABASE_URL` pointing at staging and `ALLOW_LIVE_SUPABASE=1` set deliberately.
- **Do not deploy the new API version before the migrations are applied.** Section 4 lists the order.

## 4. Apply

Run in this order. Stop at the first failure.

1. Apply the migrations:
   ```bash
   npm run db:migrate -- apply
   ```
   Each migration runs in its own transaction and is recorded in `parmana_schema_migrations`. A failure rolls back that migration and leaves earlier ones applied.
2. Check: `npm run db:migrate -- status` ends with `0 pending`.
3. Check the schema in the SQL editor:
   ```sql
   select to_regclass('authority_grant_cumulative_totals');
   select column_name, is_nullable, column_default
     from information_schema.columns
    where table_name = 'authority_grant_cumulative_totals'
    order by ordinal_position;
   ```
   Expect the table name, and four columns: `grant_id`, `path`, `total`, `window_key`. `window_key` must be NOT NULL with no default.
4. Check the primary key:
   ```sql
   select conname, pg_get_constraintdef(oid)
     from pg_constraint
    where conrelid = 'authority_grant_cumulative_totals'::regclass
      and contype = 'p';
   ```
   Expect `PRIMARY KEY (grant_id, path, window_key)`.
5. Only now deploy the API version that contains commit `445099f` or later. Follow the normal deployment steps in `docs/site/deployment/production.mdx`.
6. Reload the schema cache if the API reports `PGRST205`: `NOTIFY pgrst, 'reload schema';`.

## 5. Verify after deploy

- The API starts and `/health` and `/ready` return success (use the normal checks from the deployment guide).
- A grant without `cumulativeMax` still decides as before. Pick one existing grant and run a decision through staging or a sandbox caller. Do not run a real release to check.
- **Only in staging:** propose a test grant with `"cumulativeMax"` on a test caller, approve it through maker checker, and send two decisions. The second decision that would exceed the cap must be refused with `NOT_AUTHORIZED`, and the table must show the total from the first release only. Then revoke the test grant. Do not do this in production.
- Look at the logs for `AUTHORITY_UNCLEAR` refusals on grants that have `cumulativeMax`. Any such refusal means the ledger is not reachable: check the database connection before anything else.

## 6. Rollback

The migrations are additive. Prefer rolling back the API and leaving the table in place.

1. **Before rolling back the API, revoke every grant that has a `cumulativeMax` limit.** An older API version does not know the field. It would refuse those grants as not authorized (or, because it ignores the cap, let them through without the cap). Revoke them first, so that no caller depends on a capped grant during the rollback. List them with:
   ```sql
   select grant_id, caller_id, capability, limits
     from authority_grants
    where status = 'active'
      and limits::text like '%cumulativeMax%';
   ```
2. Roll back the API to the previous release. Follow the rollback steps in the deployment guide.
3. Leave the table and the migrations recorded. The older code does not use them.
4. If the table must be removed (only with approval from the owner), run in one transaction:
   ```sql
   begin;
   drop table if exists authority_grant_cumulative_totals;
   delete from parmana_schema_migrations
    where name in ('20261207120000_add_authority_grant_cumulative_totals.sql',
                   '20261208120000_add_cumulative_window_key.sql');
   commit;
   ```
   Dropping the table loses the running totals. Record the totals first with `select * from authority_grant_cumulative_totals;` and keep the output with the change record.

## 7. Record

| Item                                                      | Value |
| --------------------------------------------------------- | ----- |
| Database (name and host, from the first line of `status`) |       |
| Snapshot identifier                                       |       |
| Commit deployed                                           |       |
| Migrations applied (names and time)                       |       |
| Staging rehearsal (date, result)                          |       |
| Post-deploy checks (who, when, result)                    |       |
| Approvals (owner and approver, with dates)                |       |

## 8. Open questions for the owner

1. Who has production database access for the apply step, and who approves it?
2. Is a maintenance window needed? The migrations take a brief lock on an empty table, so this is expected to be unnecessary. Confirm after the staging rehearsal.
3. Is the window `"day"` (UTC) acceptable for all capped grants, or should any grant use `"grant"` only?
