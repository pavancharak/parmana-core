# Recording a policy approval in the governance log

Runbook for a shipped policy version's signed approval. The steps are:

1. A maker proposes the policy change on the server.
2. A checker signs and approves it.
3. The approved policy file is saved in the repository.
4. The export appends the approval to `governance/policy-approvals.jsonl`.
5. The branch is committed and pushed.

Until the record is in the log, `verify-governance-dir` and the pre-push
preflight fail for that version, and the version is refused at runtime by design.

## Rules

- Use the read-only policy reader role (`parmana_ci_reader`). Never use the
  project owner role (`postgres`): it bypasses row-level security.
- Never paste a connection string, password, or approval envelope into chat,
  a commit, a ticket, or a file. Enter the password at the prompt.
- Keep the policy file byte-for-byte the content that was approved. Do not
  retype it by hand from memory.
- Do not hand-edit `governance/policy-approvals.jsonl`. The export is the only
  writer.
- Do not use `--no-verify` or force-push.

## 1. Maker proposes the change (PowerShell)

Save the policy as `policies\<name>\<version>\policy.json` in the checkout first,
or pass its content in the request. `reason` is required.

```powershell
cd <path-to>\parmana-core
$env:PARMANA_URL = "https://parmana-api-real.vercel.app"
$env:MAKER_TOKEN = Read-Host "Maker token"
$policy = Get-Content .\policies\refund-authorization\2.0.0\policy.json -Raw | ConvertFrom-Json
$body = @{ proposedContent = $policy; reason = "<why this change>" } | ConvertTo-Json -Depth 50
$proposal = Invoke-RestMethod -Method Post -Uri "$env:PARMANA_URL/policies/refund-authorization/1.0.0/pending-changes" -Headers @{ Authorization = "Bearer $env:MAKER_TOKEN" } -ContentType "application/json" -Body $body
$proposal | ConvertTo-Json -Depth 20
```

The URL path uses the version being replaced (`1.0.0` here). The output gives
`pendingPolicyChangeId`, and the checker needs it.

## 2. Checker signs and approves (PowerShell, one window)

The signed envelope expires in 120 seconds, so sign and submit in the same run.
Replace `<id>` with the `pendingPolicyChangeId` from step 1.

```powershell
$env:CHECKER_TOKEN = Read-Host "Checker token"
$id = "<id>"
$out = npx tsx scripts/sign-policy-change-step-up.ts --private-key-file .\checker.step-up.private.pem --key-id checker-1 --pending-policy-change-id $id --action approve 2>&1
$line = $out | Where-Object { $_ -like '{"payload"*' } | Select-Object -First 1
if (-not $line) { $out; throw "No signed envelope was printed." }
if ($line -notlike "*$id*") { throw "The envelope is not for $id. Stopping." }
$stepUp = $line | ConvertFrom-Json
$approveBody = @{ approverKeyId = "checker-1"; stepUpAuthorization = $stepUp } | ConvertTo-Json -Depth 50
Invoke-RestMethod -Method Post -Uri "$env:PARMANA_URL/policies/pending-changes/$id/approve" -Headers @{ Authorization = "Bearer $env:CHECKER_TOKEN" } -ContentType "application/json" -Body $approveBody
```

Expect `status : APPROVED` and the checker's name in `resolvedBy`.

Do not pass `--action` as the id. A blank id prompt produces an envelope for
the wrong change, which the server rejects.

## 3. Save the approved policy in the checkout

The approved content is the policy file at `policies\<name>\<version>\policy.json`.
If the file is not on disk yet, save it. Check it exists:

```powershell
Test-Path .\policies\refund-authorization\2.0.0\policy.json
```

The export compares the database record with this file. If the file is missing
or differs from what was approved, the export refuses with "matches no policy file".

## 4. Export the approval to the governance log

Use the read-only reader role. Enter its password at the prompt.

```powershell
cd <path-to>\parmana-core
$template = "postgresql://parmana_ci_reader.<project-ref>:[YOUR-DATABASE-PASSWORD]@<pooler-host>:5432/postgres"
$env:CI_DATABASE_URL = $template.Replace("[YOUR-DATABASE-PASSWORD]", (Read-Host "parmana_ci_reader password"))
npx tsx scripts/policy-approval-log.ts export --policy <name>
npx tsx scripts/policy-approval-log.ts verify --require-coverage
```

Expected output:

- `Appended 1 approval(s); the log now holds <n>.`
- `The log verifies: the chain is intact and every signature checks out.`

If the reader role's password is wrong, the export fails with
`password authentication failed for user "parmana_ci_reader"`. Reset the
password in the SQL editor with
`alter role parmana_ci_reader password '<new-password>';`, using letters and
digits only, then rerun. Never reuse a password that has been shared in chat.

Use the template above. Do not put the password into the command itself.

Other failures:

| Message                                     | Cause                                                           | Fix                                                       |
| ------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------- |
| `matches no policy file in this repository` | the policy file is missing or differs from the approved content | Step 3                                                    |
| `record ... changed or disappeared`         | the logged record no longer matches the database                | Stop. Do not edit the log. Report it to the policy owner. |
| `permission denied` on the table            | the role lacks SELECT                                           | Grant it. Do not switch to the owner role.                |

## 5. Commit and push the branch

Commit the policy file and the log together, with sign-off and the trailers:

```powershell
git add policies/<name>/<version>/policy.json governance/policy-approvals.jsonl
git commit -s -m "governance: record <name> <version> approval" -m "Appends the signed checker approval to the governance log and adds the policy file the approval covers.`n`nClaude-Session: https://claude.ai/code/session_016dzNudThtGLdWxpm27ht9p`nCo-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
git push -u origin <claude-branch>
```

Push only to a `claude/` branch, never to `main`. If the push preflight fails,
read the output. Do not bypass it.

## 6. After the export

- Reset the reader password to a new value. Any password that has been typed
  into chat counts as shared.
- Check that no connection string or password is in any file, commit, or log:
  `git grep -n "postgresql://" -- . ":!docs/dev"` should show nothing sensitive.

## Credentials

- The reader password belongs to the database team. Rotate it when shared.
- Do not store `CI_DATABASE_URL` in the repo, a committed `.env`, or CI logs.
