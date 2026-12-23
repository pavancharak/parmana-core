# Exporting policy approvals to the governance log

Runbook for recording a shipped policy version's signed approval in
`governance/policy-approvals.jsonl`. Until the record is in the log,
`verify-governance-dir` and the pre-push preflight fail for that version, and
the version is refused at runtime by design.

## When to run it

After a checker approves a policy change on the server
(`POST /policies/pending-changes/:id/approve` returns `status: APPROVED`), and
before the branch that ships the new `policies/{name}/{version}/policy.json` is
pushed.

## Prerequisites

- A checkout of the branch that contains `policies/{name}/{version}/policy.json`
  for the approved version.
- Node dependencies installed (`npm ci`) and `npm run build:packages` run.
- A **read-only** database role for the policy reader. In the repo this is the
  role named in `CI_DATABASE_URL` (currently `parmana_ci_reader`). Do not use the
  project owner role (`postgres`): it bypasses row-level security, and the
  export refuses to rely on it.

Never paste the connection string, or its password, into chat, a commit, a
ticket or a script. Set it per session in your shell, as shown below.

## Steps (PowerShell)

```powershell
cd <path-to>\parmana-core
$template = "postgresql://parmana_ci_reader.<project-ref>:[YOUR-DATABASE-PASSWORD]@<pooler-host>:5432/postgres"
$env:CI_DATABASE_URL = $template.Replace("[YOUR-DATABASE-PASSWORD]", (Read-Host "parmana_ci_reader password"))
npx tsx scripts/policy-approval-log.ts check-db
npx tsx scripts/policy-approval-log.ts export --policy <policy-name>
npx tsx scripts/policy-approval-log.ts verify --require-coverage
```

Steps:

1. `check-db` compares the log with the database and writes nothing. It must
   report the log is up to date for the approved version, or report only the
   missing record.
2. `export --policy <name>` appends only that policy's missing records. It
   refuses to write if a logged record changed or disappeared, and it refuses if
   a record does not match a `policies/{name}/{version}/policy.json` in the repo.
3. `verify --require-coverage` checks the hash chain, each signature, and that
   every shipped version has a matching approval.

Then commit the changed `governance/policy-approvals.jsonl` on a `claude/`
branch, with sign-off (`git commit -s`), and push that branch. Do not push to
`main`.

## If something fails

- **`CI_DATABASE_URL` missing or wrong:** the connection string is incomplete.
  Re-copy it from the Supabase Connect dialog, using the reader role's user name
  and its password.
- **Permission denied on the table:** the role lacks `SELECT` on the approval
  records. Grant it in the database; do not switch to the owner role.
- **"record changed or disappeared":** stop. Do not edit the log by hand. Report
  it to the policy owner.
- **"does not match a policies/... file":** the checkout is not on the branch
  that contains the approved `policy.json`. Check out that branch and rerun.

## Credentials

- The reader password is held by the database team. Rotate it if it has been
  shared in chat or a file.
- Do not store `CI_DATABASE_URL` in the repo, in `.env` files committed to git,
  or in CI logs.
