# Production database migrations

How Parmana's production database (Supabase project `parmana-production-db`, project reference `ltjadvsjlpcygborxzet`) is migrated, what each step does, and what to do when something goes wrong. Written 2026-11-29, from the state of `main` on that day.

The project reference is not a secret. It is committed in [supabase/production-target.json](../../../supabase/production-target.json). Secrets are never written in this file or in the repository.

## 1. What runs, and when

Migrations live in `supabase/migrations/`. They are applied to production by [.github/workflows/migrations-production.yml](../../../.github/workflows/migrations-production.yml).

- **Trigger.** A push to `main` that changes `supabase/migrations/**`, or a manual run (**Actions → Production migrations → Run workflow**, on `main`).
- **Two jobs, both in the `production` environment:**
  1. **plan** runs the preflight, lists the migrations recorded in production and the pending ones, prints the dry run, and takes a backup. It applies nothing.
  2. **apply** runs only after **plan** succeeds, and only after a second approval. It runs `supabase db push --yes`.
- **Two approvals per run.** The `production` environment requires a reviewer. A reviewer must approve before **plan** can read the production secrets, and again before **apply** can run. Administrator bypass must be off, so the rule applies to every run, including the owner's.
- **Only pending migrations are applied.** The Supabase CLI compares the files with production's migration history, and skips any migration that is already recorded. Nothing is re-run.
- **Concurrency.** One production run at a time (`cancel-in-progress: false`). A run started while another is waiting queues behind it.

Migrations are applied only through this workflow. Do not run `db push` or the SQL Editor against production by hand, except in the emergency case in section 7.

## 2. Required setup (owner)

These live in GitHub, not in the repository, so they have to be checked by hand. Settings are at `github.com/pavancharak/parmana-core/settings`.

| Where                                          | Name                       | What it is                                                                                                      |
| ---------------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Environment `production` → secrets             | `SUPABASE_ACCESS_TOKEN`    | Supabase personal access token, scoped to `parmana-production-db` (see section 3).                              |
| Environment `production` → secrets             | `SUPABASE_DB_PASSWORD`     | The database password for `parmana-production-db`.                                                              |
| Environment `production` → secrets             | `SUPABASE_DB_URL`          | The **Session pooler** connection string, IPv4, with the password filled in. See section 4.                     |
| Repository → secrets                           | `SUPABASE_DB_URL_READONLY` | Connection string for the read-only role used by the daily drift check (section 6). Not used by the apply path. |
| Environment `production` → protection          | Required reviewers         | `pavancharak`. "Prevent self-review" is off, because the owner is the only reviewer.                            |
| Environment `production` → protection          | Administrator bypass       | **Off.**                                                                                                        |
| Environment `production` → deployment branches | Selected branches          | `main` only.                                                                                                    |

The project reference is in [supabase/production-target.json](../../../supabase/production-target.json), not in the environment. The preflight reads it from there. An old environment variable named `SUPABASE_PROJECT_ID`, if it still exists, is not read by the workflow and can be deleted.

Secret names are checked by the preflight. A missing secret stops the run before approval is requested, with the name of the missing secret in the error. It never prints a value.

## 3. The Supabase access token

- Created at **Account preferences → Access Tokens → Generate new token**. Name: `github-migrations`.
- Expiry: 90 days from creation. The token created on 2026-11-29 expires on **2027-02-27**. Rotate it before then. Set a calendar reminder for two weeks before.
- Scope: organization `Justifiable GenAI™`, project `parmana-production-db` only.
- Permissions: Project Settings **Read**; Migrations **Read-write**. Nothing else. Access cannot be changed after creation. To change it, delete the token and create a new one.
- Supabase shows the token once. Paste it straight into the environment secret, and never into a chat, a file in the repository, or a commit message.
- To rotate: create the new token with the same scope, update `SUPABASE_ACCESS_TOKEN` in the `production` environment, run the plan job, then delete the old token from the Access Tokens list.

## 4. Which connection string to use

Supabase offers two connection types for this project:

- **Direct connection** (`db.<ref>.supabase.co`). Resolves to IPv6 only on this project. Docker on the owner's Windows machine could not reach it ("Network is unreachable"), and it is not reliable from every network.
- **Session pooler** (`aws-0-<region>.pooler.supabase.com`, port 5432, user `postgres.<ref>`). Works over IPv4. **Use this for `SUPABASE_DB_URL`.**

To get it: open the project's **Connect** dialog, choose the **Session pooler** tab, copy the string, and replace `[YOUR-PASSWORD]` with the database password. The user name includes the project reference after a dot. If the host and user don't match what the Connect dialog shows, the backup step will fail.

**Database password.** If you don't have it, reset it under **Project Settings → Database**. A reset breaks every connection that uses the old password, including any application that connects with it, so update those first.

## 5. The plan job, step by step

1. **Preflight** (`scripts/check-production-config.sh plan`). Checks that `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` and `SUPABASE_DB_URL` are set, and that the project reference in `supabase/production-target.json` is a valid reference (20 lowercase letters). It writes `SUPABASE_PROJECT_ID` for later steps. It never prints a secret value.
2. **Migration list** (`migration list --remote`). Read-only. Shows the migrations production has recorded, and the ones pending. A pending migration has a local file and no remote record.
3. **Dry run** (`db push --dry-run --remote`). Prints what **apply** would do. It changes nothing. Its output is also saved to the job log.
4. **Backup.** Reads the server's major version, then runs `pg_dump -Fc` from the Postgres image with the same major version. The dump is then checked with `pg_restore --list`. The job fails if the table of contents has no entries.
5. **Artifact.** The dump is uploaded as `production-backup-<run id>`, kept for 30 days. The artifact contains all production data. It is visible to people with access to the repository's Actions runs.

**What to check before approving the apply.** Open the plan job's log and confirm:

- the migration list shows only the migrations you expect as pending;
- the dry run lists exactly those migrations, in the same order;
- the backup step printed `Backup verified: <n> entries`, with `<n>` above zero;
- for any destructive migration (a `DROP` or a column removal), the owner has approved it in writing. See section 8.

If any of these doesn't match, do not approve **apply**. Reject the run, or let it finish without approving.

## 6. The apply job

1. **Preflight** (`scripts/check-production-config.sh apply`). The same check, without the backup URL, because apply doesn't take a backup.
2. **Apply** (`db push --remote --yes`). Applies the pending migrations in filename order. It records each one in production's history.

If apply fails part-way, the state of production is not known from the log alone. Before anything else, run the migration list (**plan** job, or `supabase migration list --remote` from a machine with access) to see which migrations were recorded. Read the error, then decide: fix the failing migration in a new PR, or restore from the backup (section 7). Do not edit the migration history by hand.

## 7. Restoring from a backup

Restores are rare and need the owner's approval. Never restore over the production database in place. Restore into a **new, scratch database** first, check it, and only then decide what to do.

To check a dump without restoring anything, run `pg_restore --list` on it. The workflow already does this (plan job, step 4).

To restore into a scratch database, create one in the Supabase dashboard (or a local Postgres) and run `pg_restore` into it. Use `--no-owner` so the roles in the dump are not required. The command shape is:

```
pg_restore --no-owner -d "<scratch database URL>" /backup/prod.dump
```

Run it inside a `postgres:17` container, as in the workflow, so the client version matches the server.

Restoring production over itself means losing every write made since the backup. That is an owner decision, recorded in writing, and it is never a routine step.

## 8. Destructive migrations

A migration that drops a table or a column needs the owner's written approval before **apply** runs. The approval should name each migration and say why it is safe. A good approval says what the data was, how many rows existed when it was checked, and where the backup is.

Destructive migrations on `main` as of 2026-11-29:

- `20261121120000_drop_legacy_signature_from_execution_trust_records.sql`: drops the `signature_json` column from `execution_trust_records`. Checked on 2026-11-29: zero rows had a non-null value.
- `20261121130000_drop_overrides_table.sql`: drops the `overrides` table. Checked on 2026-11-29: zero rows.

Both headers say "Apply only after the owner's approval". The owner has to write that approval in a comment on the PR that adds the migration, or in a decision record under `production-readiness/decisions/`, before the apply job is approved. This runbook does not give that approval.

A check that flags new destructive migrations automatically is not in place yet. Until it is, the reviewer checks the migration list in the plan job's log.

## 9. The drift check

[.github/workflows/migration-drift.yml](../../../.github/workflows/migration-drift.yml) runs daily at 06:37 UTC. It compares the migration files with production's history table (`supabase_migrations.schema_migrations`), using the read-only role from `SUPABASE_DB_URL_READONLY`. It fails if a migration is pending, or if production records one the repository does not have. While migrations are pending, the job fails on purpose.

To create the read-only role, use the SQL in the description of PR #827. It grants `SELECT` on the history table, and nothing else. Store its connection string as `SUPABASE_DB_URL_READONLY`. Until the role and the secret exist, the job fails on every run, by design.

## 10. Troubleshooting

| Symptom                                                  | Cause                                                                                              | Fix                                                                                                                    |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| The preflight fails and names a missing secret           | The secret is not set in the `production` environment, or it is set at repository level instead.   | Add it under the `production` environment (section 2).                                                                 |
| The preflight says the project reference is not valid    | `supabase/production-target.json` was changed to something that is not a reference.                | Restore the reference, through a reviewed PR.                                                                          |
| `--remote= has an empty value`                           | An environment variable was read as empty. This was the failure that led to the preflight.         | Run the preflight; it now stops before approval.                                                                       |
| `network is unreachable` to `db.<ref>.supabase.co`       | The direct connection resolves to IPv6 only.                                                       | Use the Session pooler string in `SUPABASE_DB_URL` (section 4).                                                        |
| `server version mismatch` from `pg_dump`                 | The client image is older than the server.                                                         | The workflow picks the image from the server's version. A manual run must use a `postgres:<major>` image that matches. |
| The backup step fails at `psql` or `pg_dump`             | Wrong connection string, wrong password, or the pooler user name is missing the project reference. | Re-copy the Session pooler string from Connect and check the user name.                                                |
| `Backup verified` is missing, or the entry count is zero | The dump is empty or unreadable.                                                                   | Do not approve **apply**. Investigate the backup step first.                                                           |
| The plan job waits and never starts                      | No reviewer has approved the `production` environment.                                             | Open the run and approve it.                                                                                           |
| The drift check fails                                    | A migration is pending, or the read-only role or secret is missing.                                | Read the log. Pending migrations are the expected failure until they are applied.                                      |
| `docker` cannot connect (local runs)                     | Docker Desktop is not running.                                                                     | Start Docker Desktop, then `docker compose up -d postgres`.                                                            |

## 11. Current state (2026-11-29)

- **Workflow.** Plan and apply jobs, the preflight, and the backup are on `main` once #836 and #837 are merged.
- **Production.** Its history has every migration up to `add_transaction_status_events`. Eleven migrations are pending, from `20261118120000_add_policy_v2_state.sql` to `20261126120000_deny_anon_and_authenticated_table_access.sql`, including the two destructive migrations in section 8.
- **Backup taken.** `parmana-prod-20261129-1620.dump`, 1,763,074 bytes, 957 table-of-contents entries, dumped from server version 17.6 with pg_dump 17.12. It is on the owner's machine in `D:\backups`, outside the repository. The GitHub artifact from a workflow run expires after 30 days, so keep a copy of any dump you need outside GitHub.
- **First plan run.** It failed before any production call, because the project reference was read as empty from a GitHub environment variable. The preflight fix (#837) is a draft awaiting review, and makes that failure stop earlier with a clear message.
- **Not yet done.** The read-only role for the drift check has not been created. The owner's written approval of the destructive migrations has not been given.

## 12. Who decides what

- **The owner (Pavan Charak)** approves production runs, approves destructive migrations in writing, and owns the environment settings and the access token.
- **Changes to this runbook, the workflow or the preflight** go through a reviewed pull request. The workflow and the preflight are not in the CODEOWNERS list for `production-readiness/`, so they need the owner's review by convention, not by rule.

## 13. Before every production run

- [ ] The change being migrated has been reviewed, and its migrations are in `supabase/migrations/`.
- [ ] Any destructive migration has the owner's written approval.
- [ ] A backup from this week exists, or the plan job is about to make one.
- [ ] Administrator bypass is off, and the required reviewer is set.
- [ ] The access token expires after the planned run, and is not close to its expiry date (section 3).
- [ ] After the run: the drift check passes the next day, and the run is recorded in the PR or the decision record.
