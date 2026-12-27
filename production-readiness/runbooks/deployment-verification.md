# Runbook: deployment verification (G8)

Purpose: confirm the deployed service is up, on the expected release, and refusing what it should refuse.
Run this after each release deploys, and before the owner record `deployment-verification.json` is signed.

## Inputs

- Release version (for example `6.0.7`).
- Production base URL of the deployed service (not written in this repo; keep it in the owner's notes).
- Protection bypass secret for the host, from the host's dashboard. Never paste it into chat, a commit or a log.

## Steps

1. Check the health endpoint answers with the bypass header:
   `curl -i -H "x-vercel-protection-bypass: <secret>" <base-url>/health`
   Expect HTTP 200 and a body reporting status `UP`.
2. Check the service refuses an unauthenticated request:
   `curl -i <base-url>/` with no bearer token. Expect a 401 or 403, never a 200 with data.
3. Check the running build matches the release: record the deployment ID and commit SHA from the host dashboard, and confirm the SHA is the release commit.
4. Check the service starts without a policy directory and reads its key from the configured source (see the connect config notes).
5. Record the results in the evidence log below.

## Evidence to save

Copy this block into `production-readiness/evidence/logs/deployment-verification-<version>-<YYYY-MM-DD>.md`:

```
Release: <version>
Date (UTC): <YYYY-MM-DD HH:MM>
Operator: <name>
Step 1 status: <code> body: <status>
Step 2 status: <code>
Step 3 deployment ID: <id>, commit: <sha>
Step 4 result: <pass or fail, with reason>
Problems found: <none, or describe>
```

## Pass criteria

All four steps pass. Any failure stops the release until it is fixed and this runbook is rerun in full.
