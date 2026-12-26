# Runbook: check whether a merged change reached production

- **Owner:** Pavan Charak
- **Why this exists:** a merged change to `main` does not always reach the live API. On 2026-12-26, merge `c59330b` (PR #1095) and merge `8143056` (PR #1097) had no production deployment for a long time. The live API stayed on `6e694ab` until `8895e29` deployed at 05:19 UTC. Use this runbook before saying a change is live.

## When to use it

Use it after any merge that changes the API, and before any step that relies on the live API (for example, the G-5 run or an acceptance check against `parmana-api-real.vercel.app`).

## Step 1: find the merge commit

```bash
gh api repos/pavancharak/parmana-core/pulls/<PR_NUMBER> --jq '{merged, merge_commit_sha}'
```

Record the `merge_commit_sha`. Every later step uses that SHA.

## Step 2: check the GitHub deployment records for the commit

```bash
gh api "repos/pavancharak/parmana-core/deployments?sha=<MERGE_SHA>" --jq '.[] | "\(.created_at) \(.environment) id=\(.id)"'
```

Look for a line with `Production – parmana-api-real`.

- **Found:** go to step 3.
- **Not found:** the production build has not started for this commit. Go to step 5.

## Step 3: read the production deployment status

```bash
ID=<DEPLOYMENT_ID_FROM_STEP_2>
gh api "repos/pavancharak/parmana-core/deployments/$ID/statuses" --jq '.[0] | "\(.created_at) \(.state) \(.environment_url // "")"'
```

- `success`: the build finished. Go to step 4.
- `pending` or `in_progress`: wait and repeat this step.
- `failure` or `error`: open the Vercel dashboard (step 5) and read the build log.

## Step 4: check the live API

```bash
curl -s https://parmana-api-real.vercel.app/health
curl -s https://parmana-api-real.vercel.app/openapi.yaml | grep -c "<a path that the change added>"
```

Then test the change itself. For the key ID fix (PR #1097), run:

```bash
curl -s -o /dev/null -w "%{http_code}\n" "https://parmana-api-real.vercel.app/keys/alias%2Fparmana-prod"
```

Expected: `200`. A `400` with `keyId has an invalid format.` means the old build is still serving.

## Step 5: when no production deployment exists

1. Note the time, the merge SHA, and the last production deployment (the most recent `Production – parmana-api-real` line from step 2, which is the last SHA that did deploy).
2. In the Vercel dashboard, open the `parmana-api-real` project and find the deployment for the merge SHA. Look for:
   - **Rate limit:** the check or deployment says "Deployment rate limit". The Vercel checks on the pull request will show this too.
   - **Skipped build:** `vercel.json` has an `ignoreCommand` that skips the build when only docs change. It only skips when every changed file is docs or `*.md`. A code or spec change should always build. If it was skipped, check the changed file list.
   - **Failed build:** read the build log for the first error.
3. If the cause is the rate limit, retry the deployment from the Vercel dashboard once the limit resets, or raise the limit.
4. Do not treat the change as live until step 3 reports `success` and step 4 confirms the new behaviour.

## Known causes, as of 2026-12-26

| Symptom                                                           | Cause found                                                                 | Action                                                                                   |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| No production deployment for a merge                              | Vercel deployment rate limit                                                | Retry or raise the limit (step 5)                                                        |
| Many preview builds for `claude/` branches                        | Each push to a `claude/` branch creates a preview build                     | PR #1096 disables automatic deployment for `claude/*`; verify it with a throwaway branch |
| Preview builds for `claude/` branches still appear after PR #1096 | The pattern `claude/*` may not match in the `git.deploymentEnabled` setting | Test with a throwaway branch; if it does not match, list branch names explicitly         |

## Record each check

Add a dated line to the offering draft (`docs/dev/OFFERING_ACCEPTANCE_DRAFT.md`) with the merge SHA, the deployment state, and what the live API returned. Do not rewrite earlier entries.
