# Production database migrations

How Parmana's production database is migrated: the Supabase project `parmana-production-db` (project reference `ltjadvsjlpcygborxzet`, Mumbai region), what each step does, how to run it, and what to do when something goes wrong.

Written 2026-11-29, from `main` and the runs of that day. Where something was not verified, this runbook says so.

The project reference is not a secret. It is committed in [supabase/production-target.json](../../../supabase/production-target.json). No secret value is written in this file or anywhere in the repository.

## 1. Quick reference

| Question                                          | Answer                                                                                                                                                    |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where do I run it?                                | **Actions → Production migrations → Run workflow**, on branch `main`.                                                                                     |
| What does it change?                              | Only the migrations in `supabase/migrations/` that production has not recorded. Nothing else.                                                             |
| How many approvals?                               | Two. One before the **plan** job runs, one before the **apply** job runs. Both are in the environment named **`production.`** (with the trailing period). |
| What does the plan job do?                        | Checks the secrets, lists the migrations, prints the dry run, and takes a backup. It changes nothing in production.                                       |
| What does the apply job do?                       | Runs `supabase db push --yes`. Only after the plan job succeeded and you approved it.                                                                     |
| Which connection does the CLI and the backup use? | The **Session pooler** string, stored as the `SUPABASE_DB_URL` secret. Not the direct connection. See section 4.                                          |
| Where is the access token?                        | Environment secret `SUPABASE_ACCESS_TOKEN`. Expires **2027-02-27**. See section 3.                                                                        |
| What if it fails?                                 | Find the symptom in section 10. Do not run `db push` by hand.                                                                                             |

## 2. What runs, and when

Migrations live in `supabase/migrations/`. They are applied to production by [.github/workflows/migrations-production.yml](../../../.github/workflows/migrations-production.yml).

- **Triggers.** A push to `main` that changes `supabase/migrations/**`, or a manual run on `main`.
- **Two jobs.**
  1. **plan**: preflight, then migration list, then dry run, then backup, then upload the backup as an artifact. Read-only with respect to the schema.
  2. **apply**: runs only if **plan** succeeded. Preflight, then `db push --yes`.
- **Two approvals.** Both jobs use the environment `production.`. The environment's required reviewer must approve each job before it can read the secrets. Administrator bypass is off, so the rule applies to every run, the owner's included.
- **Only pending migrations are applied.** The CLI compares the migration files with the history production has recorded, and skips any migration already recorded. Nothing is re-run.
- **One run at a time.** The workflow uses a concurrency group with `cancel-in-progress: false`, so a second run queues behind the first.

Migrations are applied only through this workflow. Do not run `db push` against production by hand, except in the emergency in section 7.

## 3. Required GitHub setup (owner)

These live in GitHub. They are not in the repository and cannot be checked from the repository alone. Open `github.com/pavancharak/parmana-core/settings`.

### 3.1 The environment is named `production.`

The environment holding the production secrets is named **`production.`**, with a trailing period. This is the name it was created with. GitHub does not allow renaming environments.

The workflow refers to it by that exact name. If a workflow refers to `production` (without the period), GitHub uses a different, empty environment: it has no secrets, no reviewer, and no approval gate. This is the mistake that caused the first failed run of 2026-11-29 (section 10). If the environment is ever renamed or re-created, change `environment:` in both jobs of the workflow in the same pull request.

### 3.2 Settings of `production.`

| Setting                                                                             | Value                                                                                |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Required reviewers                                                                  | `pavancharak`. "Prevent self-review" is off, because the owner is the only reviewer. |
| Wait timer                                                                          | Off.                                                                                 |
| Administrator bypass ("Allow administrators to bypass configured protection rules") | **Off.**                                                                             |
| Deployment branches and tags                                                        | Selected branches: `main` only.                                                      |

Confirm all four settings after any change to the environment.

### 3.3 Secrets and variables of `production.`

| Kind     | Name                    | Value                                                                                                                    |
| -------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Secret   | `SUPABASE_ACCESS_TOKEN` | Supabase access token (section 4).                                                                                       |
| Secret   | `SUPABASE_DB_PASSWORD`  | The database password for `parmana-production-db`.                                                                       |
| Secret   | `SUPABASE_DB_URL`       | The **Session pooler** connection string, with the password in place of `[YOUR-PASSWORD]`. See section 5.                |
| Variable | `SUPABASE_PROJECT_ID`   | Not used by the workflow any longer. Can be deleted. The project reference comes from `supabase/production-target.json`. |

Repository secret (not in the environment): `SUPABASE_DB_READER_PASSWORD`, the reader password for the drift check (section 10).

### 3.4 The preflight

Both jobs begin with `scripts/check-production-config.sh`. It checks that the required secrets are set, and that the project reference in `supabase/production-target.json` is a valid Supabase reference (20 lowercase letters). If a secret is missing it stops with an error that names the secret, and it never prints a value. It writes `SUPABASE_PROJECT_ID` for the later steps.

The preflight runs after the approval, because the secrets are only available after it. Its failures are therefore seen after the approval click. An approval does not mean the configuration is correct.

## 4. The Supabase access token

- Created at **Account preferences → Access Tokens → Generate new token**. Name: `github-migrations`.
- Expiry: 90 days. The token created on 2026-11-29 expires on **2027-02-27**. Rotate it before then. Set a calendar reminder two weeks ahead.
- Scope: organization `Justifiable GenAI™`, project `parmana-production-db` only.
- Permissions: **Project Settings: Read**, **Migrations: Read-write**. Nothing else. Access cannot be changed after creation. To change it, delete the token and create a new one.
- Supabase shows the token only once. GitHub cannot show it again. If the value is lost, create a new token.
- Never paste a token or password into a chat, a file in the repository, or a commit message.

**Rotation.** Create a new token with the same scope. Update `SUPABASE_ACCESS_TOKEN` in `production.`. Run the plan job and check that it reaches the migration list. Then delete the old token from the Access Tokens list.

## 5. The connection string

Supabase offers two ways to connect to this project. They are not interchangeable from GitHub's runners.

- **Direct connection** (`db.<ref>.supabase.co`). **IPv6 only** on this project. Docker on the owner's Windows machine could not reach it ("Network is unreachable"). The GitHub runner reports "IPv6 is not supported on your current network". Do not use it.
- **Session pooler** (`aws-0-<region>.pooler.supabase.com`, port 5432, user `postgres.<ref>`). Works over IPv4. **Use this.**

To get it: open the project's **Connect** dialog, choose the **Session pooler** tab, and copy the string. Replace `[YOUR-PASSWORD]` with the database password. The user name must include the project reference after a dot, and the host must be the pooler's, not `db.`.

The Session pooler string is stored as `SUPABASE_DB_URL`. Three things use it:

- the backup (`pg_dump` and `pg_restore --list`, in the plan job);
- the three CLI commands, which take it as `--remote="$SUPABASE_DB_URL"`: `migration list`, `db push --dry-run`, and `db push --yes`.

**Database password.** If the password is not known, reset it under **Project Settings → Database**. A reset breaks every connection using the old password, including any application that uses it. Update those first, then update `SUPABASE_DB_URL` and `SUPABASE_DB_PASSWORD` together.

## 6. The plan job, step by step

1. **Checkout and Node.** `actions/checkout` and `actions/setup-node` (Node 24.22.2).
2. **Preflight** (`check-production-config.sh plan`). Requires `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` and `SUPABASE_DB_URL`, and a valid project reference.
3. **Migration list** (`supabase migration list --remote=$SUPABASE_DB_URL`). Read-only. Shows the migrations production has recorded, and the pending ones (local file, no remote record).
4. **Dry run** (`supabase db push --dry-run --remote=$SUPABASE_DB_URL`). Changes nothing. Its output is also saved to the job log.
5. **Backup.** Reads the server's major version, takes `pg_dump -Fc` from the Postgres image with the same major version, and checks the dump with `pg_restore --list`. The job fails if the table of contents has no entries.
6. **Artifact.** The dump is uploaded as `production-backup-<run id>`, kept for 30 days. It contains all production data. It is visible to anyone who can see the repository's Actions runs.

**What to check before approving the apply job.** Open the plan job's log:

- the migration list shows only the migrations you expect as pending;
- the dry run lists exactly those migrations, in the same order;
- the backup step printed `Backup verified: <n> entries`, with `<n>` above zero;
- any destructive migration (a `DROP` or a column removal) has the owner's written approval (section 8).

If any of these doesn't match, do not approve the apply job. Let the run stop, or reject it.

## 7. The apply job

1. **Checkout and Node.**
2. **Preflight** (`check-production-config.sh apply`). Requires the access token and the database password. It does not need the backup URL, but the CLI needs `SUPABASE_DB_URL`, which is passed in the job environment.
3. **Apply** (`supabase db push --remote=$SUPABASE_DB_URL --yes`). Applies the pending migrations in filename order and records each one.

If apply fails part-way, the state of production is not known from the log alone. Before anything else, run the migration list to see what was recorded. Then decide: fix the failing migration in a new PR, or restore from the backup (section 8). Do not edit the migration history by hand.

## 8. Restoring from a backup

Restores are rare and need the owner's approval. Never restore over production in place. Restore into a **new, scratch database** first, check it, then decide what to do.

To check a dump without restoring anything, run `pg_restore --list` on it. The plan job does this.

To restore into a scratch database, create one (in the Supabase dashboard, or a local Postgres), then run `pg_restore` inside a `postgres:<major>` container, so the client version matches the server:

```
pg_restore --no-owner -d "<scratch database URL>" /backup/prod.dump
```

`--no-owner` skips the role assignments in the dump, so the roles it names are not required.

Restoring production over itself loses every write made after the backup. That is an owner decision, recorded in writing, and it is never a routine step.

## 9. Destructive migrations

A migration that drops a table or a column needs the owner's written approval before the apply job is approved. The approval must name each migration and say why it is safe. A good approval says what the data was, how many rows were there when it was checked, and where the backup is.

Destructive migrations on `main` as of 2026-11-29:

- `20261121120000_drop_legacy_signature_from_execution_trust_records.sql`: drops the `signature_json` column from `execution_trust_records`. Checked on 2026-11-29: zero non-null values.
- `20261121130000_drop_overrides_table.sql`: drops the `overrides` table. Checked on 2026-11-29: zero rows.

The owner's approval of these two is recorded in [PRG-D8](../../../production-readiness/decisions/PRG-D8-apply-destructive-migrations.md) (in [#839](https://github.com/pavancharak/parmana-core/pull/839), a draft). It is conditional: the apply job is approved only after the plan job's backup check passes and its dry run has been read. The approval in GitHub is a separate step.

A check that flags new destructive migrations automatically is not in place yet. Until it is, the reviewer checks the migration list in the plan job's log.

## 10. The drift check

[.github/workflows/migration-drift.yml](../../../.github/workflows/migration-drift.yml) runs daily at 06:37 UTC. It compares the migration files with the history table (`supabase_migrations.schema_migrations`), using the read-only role `parmana_migration_reader`. It fails if a migration is pending, or if production records one the repository does not have. While migrations are pending, it fails on purpose.

**The read-only role** is created by the migration `20261130120000_create_migration_reader_role.sql`. It has `SELECT` on the history table, and nothing else. The migration creates it with no login. The owner gives it a login and a password once, outside the repository:

```sql
ALTER ROLE parmana_migration_reader WITH LOGIN PASSWORD '<from the secret manager>';
```

**The repository secret** is `SUPABASE_DB_READER_PASSWORD`. It holds only the reader's password, never a connection string. The drift workflow builds the connection string from it with [scripts/build-db-url.sh](../../../scripts/build-db-url.sh). The role name, project reference and pooler host come from [supabase/production-target.json](../../../supabase/production-target.json), so the password is the only secret involved.

Rules for the password:

- at least 16 characters, with no spaces or line breaks;
- it may contain any other character, because the script URL-encodes it.

The daily credentials check fails if the password is missing or breaks these rules. It never prints the value.

The old secret `SUPABASE_DB_URL_READONLY` held a whole connection string. It is replaced by `SUPABASE_DB_READER_PASSWORD`, and should be deleted once the new one works.

## 11. Troubleshooting

Each row is a failure seen on 2026-11-29, or one the design anticipates.

| Symptom                                                                                                 | Cause                                                                                                                                                                               | Fix                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| The plan job waits and never starts                                                                     | No reviewer has approved the environment yet.                                                                                                                                       | Open the run and click **Review deployments**.                                                                                                  |
| The plan job runs for about 10 seconds with no approval gate, and the preflight reports missing secrets | The job used an environment that does not exist with that name, so GitHub created an empty one. The workflow's `environment:` did not match the environment that holds the secrets. | Make `environment:` in both jobs match the environment name exactly. The current name is `production.` (section 3.1).                           |
| `--remote= has an empty value`                                                                          | An environment variable was read as empty.                                                                                                                                          | The preflight now stops before any call and names the missing item. Use the committed project reference (section 3.4).                          |
| `IPv6 is not supported on your current network`                                                         | The CLI connected to the direct host, which is IPv6-only.                                                                                                                           | Use the Session pooler string as `SUPABASE_DB_URL`, and pass it to the CLI's `--remote` (section 5).                                            |
| `network is unreachable` to `db.<ref>.supabase.co`, from a local Docker run                             | The same IPv6-only direct host.                                                                                                                                                     | Use the Session pooler string (section 5).                                                                                                      |
| `server version mismatch` from `pg_dump`                                                                | The client image is older than the server.                                                                                                                                          | The workflow reads the server's version and picks the matching image. A manual run must use a `postgres:<major>` image that matches the server. |
| The backup step fails at `psql` or `pg_dump`                                                            | Wrong connection string or password, or the pooler user name is missing the project reference.                                                                                      | Re-copy the Session pooler string from **Connect**, and check the user name.                                                                    |
| `Backup verified` is missing, or the entry count is zero                                                | The dump is empty or unreadable.                                                                                                                                                    | Do not approve the apply job. Investigate the backup step first.                                                                                |
| The plan job fails at the migration list with an authentication error                                   | The access token or the database password is wrong or expired.                                                                                                                      | Check the token's expiry (section 4), and the password (section 5).                                                                             |
| The drift check fails                                                                                   | A migration is pending, or the read-only role or secret does not exist.                                                                                                             | Read the log. Pending migrations are the expected failure until they are applied.                                                               |
| `docker` cannot connect (local runs)                                                                    | Docker Desktop is not running.                                                                                                                                                      | Start Docker Desktop, then `docker compose up -d postgres`.                                                                                     |
| `docker run ... postgres:17` pulls an image the first time                                              | Normal. The first pull takes a few minutes.                                                                                                                                         | None.                                                                                                                                           |

## 12. History of the first runs (2026-11-29)

These are the runs that shaped this runbook. Each is kept so that the next person can see what was tried.

| Time (UTC)           | Run                          | Result                                                                                                                | Cause                                                                                                         | Fixed by                                                                                                                            |
| -------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 16:29, 16:30         | `46284270848`, `46284412623` | Failed at `migration list`.                                                                                           | `SUPABASE_PROJECT_ID`, read from an environment variable, was empty.                                          | [#837](https://github.com/pavancharak/parmana-core/pull/837): the reference is committed, and a preflight checks it.                |
| 16:39                | `46285206627`                | Failed in 10 seconds, with no approval gate, and every secret empty.                                                  | The workflow named `production`; the secrets were in `production.`.                                           | [#840](https://github.com/pavancharak/parmana-core/pull/840): the workflow uses `production.`.                                      |
| 16:49                | `46286114044`                | Approved on `production.`. Failed in 15 seconds at `migration list`.                                                  | The CLI connected to the IPv6-only direct host.                                                               | [#841](https://github.com/pavancharak/parmana-core/pull/841): the CLI uses the Session pooler string (open at the time of writing). |
| 00:35–00:37 (30 Nov) | `46287642810`, attempt 1     | **Success.** Plan and apply both approved by the owner on `production.`. Backup verified, then 11 migrations applied. | Not a failure. The workflow ran as designed from `main` at `081bdec`.                                         | Not applicable.                                                                                                                     |
| 00:43–00:45 (30 Nov) | `46287642810`, attempt 2     | **Success.** Re-run of all jobs. Plan: "Remote database is up to date." Apply: same. No changes.                      | Started with "Re-run all jobs", which also re-runs the apply job. Use **Run workflow** for a plan-only check. | Not applicable.                                                                                                                     |

The first run to reach the apply job was `46287642810` (attempt 1). It applied the 11 pending migrations, and a second run confirmed that production is up to date. See the rows above, and section 13.

## 13. Current state (2026-11-29)

- **Production history.** Up to date as of 30 November 2026 (UTC). The 11 migrations from `20261118120000_add_policy_v2_state.sql` to `20261126120000_deny_anon_and_authenticated_table_access.sql` were applied by run `46287642810`, including the two destructive migrations in section 9. Verified by a second plan run that reported "Remote database is up to date."
- **Backup of the apply run.** `production-backup-46287642810` (artifact, kept 30 days), a zip containing `prod.dump`. Checked with `pg_restore --list`: 957 table-of-contents entries, created 00:35:20 UTC, before the apply. A copy is kept on the owner's machine. The second run's backup, taken after the apply, has 938 entries; the difference matches the dropped `overrides` table and its objects.
- **Open question.** A banner on the first run said "There was a problem approving one of the gates." Both approvals are recorded, and both jobs succeeded. The cause is not determined.
- **Backup.** `parmana-prod-20261129-1620.dump`, 1,763,074 bytes, 957 table-of-contents entries, dumped from server version 17.6 with pg_dump 17.12. It is kept on the owner's machine in `D:\backups`, outside the repository. Keep a copy of any dump you need outside GitHub: a workflow artifact expires after 30 days.
- **Merged to `main`:** the workflow ([#836](https://github.com/pavancharak/parmana-core/pull/836)), the preflight ([#837](https://github.com/pavancharak/parmana-core/pull/837)), the environment name ([#840](https://github.com/pavancharak/parmana-core/pull/840)).
- **Open, draft:** the CLI change ([#841](https://github.com/pavancharak/parmana-core/pull/841)), this runbook ([#838](https://github.com/pavancharak/parmana-core/pull/838)), the owner's approval record ([#839](https://github.com/pavancharak/parmana-core/pull/839)).
- **Not yet done:** the reader password secret `SUPABASE_DB_READER_PASSWORD` (replacing the old connection-string secret); the first successful plan run; the owner's approval in GitHub of the apply job, which comes after that plan run.
- **Verified.** The CLI with the Session pooler URL worked against production in runs `46287642810`. The backup step ran in GitHub Actions and was checked by hand.
- **Not verified.** The drift check's next run, which needs the read-only role and its secret, has not been checked.

## 14. Who decides what

- **The owner (Pavan Charak)** approves production runs in GitHub, approves destructive migrations in writing, and owns the environment settings and the access token.
- **Changes to this runbook, the workflow, or the preflight** go through a reviewed pull request. The owner reviews them by convention; they are not in the CODEOWNERS list.

## 15. Before every production run

- [ ] The migrations to be applied are in `supabase/migrations/`, and their change has been reviewed.
- [ ] Any destructive migration has the owner's written approval (PRG-D8, or a later record).
- [ ] The environment is `production.`, with the reviewer set and administrator bypass off.
- [ ] The access token is not close to expiry (section 4).
- [ ] A backup from this run exists, or the plan job is about to make one.
- [ ] After the run: the migration list shows nothing pending, and the drift check passes the next day.

```

```
