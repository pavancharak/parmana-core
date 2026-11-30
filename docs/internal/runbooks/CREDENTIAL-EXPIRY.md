# Credential expiry and required secrets

The repository relies on credentials that expire, and on repository secrets that scheduled checks need. A daily check fails when one has expired, warns 30 days before, and fails when a required secret is missing. This runbook covers what it checks, how to keep it current, and what to do about each failure.

## 1. The files

| File                                                                                        | Role                                                                                                                                         |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [config/credential-expiry.json](../../../config/credential-expiry.json)                     | The credentials with an expiry date: name, where they live, the expiry date, and the rotation procedure. Names and dates only, never values. |
| [scripts/check-credentials.sh](../../../scripts/check-credentials.sh)                       | The check. Two modes: `expiry`, and `secrets`.                                                                                               |
| [.github/workflows/credentials-check.yml](../../../.github/workflows/credentials-check.yml) | Runs both checks daily at 06:41 UTC, and on demand.                                                                                          |

## 2. What is checked

**Expiry (from the file).** For each credential, the check counts the days from today to `expiresOn`:

- more than 30 days: passes, and prints the days left;
- 30 days or fewer: a warning, naming the rotation procedure;
- already passed: fails.

A date that is not `YYYY-MM-DD` fails the check.

**Required secrets (from the environment).** The workflow maps each repository secret into the environment, and the check fails if any is empty or unset. It prints the names of missing secrets, never a value.

## 3. What is not checked

- **The production environment's secrets.** A job without that environment cannot read them. Their expiry is checked from the file, but whether each secret is actually set is checked only by the production workflow's preflight, which runs before each production run.
- **The real expiry of a credential.** The check reads the date in the file. If a credential is rotated and the file is not updated, the check will report the old date.

## 4. Keeping the file current

- **When a credential is rotated,** update its `expiresOn` in `config/credential-expiry.json` in the same change, and say so in the pull request.
- **When a credential is added,** add an entry with its name, where it lives, its expiry date and its rotation procedure.
- **When a credential is removed,** remove its entry.

Do not put a value in the file, in a comment, or in a pull request.

## 5. Rotating the Supabase access token

The current token is `SUPABASE_ACCESS_TOKEN`, in the `production.` environment. It expires on 2027-02-27.

1. In Supabase, go to **Account preferences → Access Tokens → Generate new token**, with the scope in [PRODUCTION-MIGRATIONS.md, section 4](PRODUCTION-MIGRATIONS.md).
2. Copy the token once. Replace `SUPABASE_ACCESS_TOKEN` in the `production.` environment.
3. Run the production plan job, and check that it reaches the migration list.
4. Delete the old token in Supabase.
5. Set `expiresOn` in the credential file to the new token's expiry, and open a pull request.

The check warns 30 days before 2027-02-27, which is 2027-01-28. Rotate before the warning becomes a failure.

## 6. Failure messages

| Message                                                                             | Meaning                                         | What to do                                                   |
| ----------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------ |
| `<name> expired on <date> (<where>). Rotate it, then update <file>.`                | The credential has passed its expiry date.      | Rotate it (section 5 for the token), then update the file.   |
| `<name> expires on <date>, in <n> days (<where>). Rotate it before then.` (warning) | The credential is within 30 days of expiry.     | Rotate it, then update the file.                             |
| `<name> has no valid expiresOn date in <file>.`                                     | The date is not in `YYYY-MM-DD` form.           | Correct the date.                                            |
| `Missing or empty secrets: <names>. Add them, then run this check again.`           | A repository secret the check needs is not set. | Add it under **Settings → Secrets and variables → Actions**. |
| `<file> is missing.`                                                                | The file the check reads is not at that path.   | Restore the file.                                            |
| `jq is required.`                                                                   | The check cannot run.                           | Fix the environment.                                         |

## 7. The read-only password

The drift check and this check both use the read-only role `parmana_migration_reader`. Its password is the repository secret `SUPABASE_DB_READER_PASSWORD`. This check fails if it is missing or breaks the rules in [PRODUCTION-MIGRATIONS.md, section 10](PRODUCTION-MIGRATIONS.md): at least 16 characters, no spaces or line breaks. It never prints the value.

To set it:

1. The owner gives the role a login, once, with `ALTER ROLE parmana_migration_reader WITH LOGIN PASSWORD ...` (PRODUCTION-MIGRATIONS.md, section 10).
2. The owner stores that same password as `SUPABASE_DB_READER_PASSWORD`. Only the password is stored. The connection string is built from it by the workflow.

Do not store a connection string in this secret. Building it by hand is what caused the failed runs.

Its expiry is recorded in `config/credential-expiry.json` (90 days from the first set-up, 2026-11-30). The owner may choose a different period, and then changes that date in the file.

### Rotating the reader password

Order matters. Changing the role first and the secret second is what caused the earlier authentication failures, so follow these steps in this order:

1. Choose a new password of at least 16 characters, with no spaces or line breaks. Type it at a secure prompt. Do not paste it in chat, a commit or a pull request.
2. Set the role's password with `ALTER ROLE parmana_migration_reader WITH LOGIN PASSWORD ...`, using that value, in the Supabase SQL editor.
3. Replace `SUPABASE_DB_READER_PASSWORD` with the same value, straight away.
4. Run the **Migration drift** workflow by hand, and check that it passes. Until step 3 is done, the drift check fails. That is expected.
5. Set `expiresOn` in `config/credential-expiry.json` to 90 days after today, and open a pull request.

If the drift check reports `password authentication failed`, the role and the secret hold different values. Repeat steps 2 and 3 with one new value. Do not change the connection string by hand.

## 8. Testing the check locally

```
scripts/check-credentials.sh expiry config/credential-expiry.json 2026-11-30
X_SECRET=abc scripts/check-credentials.sh secrets X_SECRET
```

The cases below were run while the check was built. Each gave the stated result:

| Case                    | Expected      |
| ----------------------- | ------------- |
| Expiry 89 days away     | pass          |
| Expiry 20 days away     | warning, pass |
| Expiry passed           | fail          |
| An invalid date         | fail          |
| A required secret set   | pass          |
| A required secret empty | fail          |
| A required secret unset | fail          |

## 9. Maintenance

- **Monthly,** check that every credential in the file is still in use, and that its date is correct.
- **When the check changes,** run every case in section 8 again, and record the result in the pull request.

## Who decides

The owner rotates the production credentials, and the file records the result. Changes to the file, the script or the workflow go through a reviewed pull request.
