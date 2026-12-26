# Pending work: crypto agility and AWS production signing

**As of:** 19 December 2026
**Owner:** Pavan Charak (CODEOWNERS)
**Purpose:** One list of everything still open for the production signing fix, the audit trail, and the crypto agility phases. Each item says what is done, what is blocked, and the steps to finish it. Owner decisions are marked and are not to be taken by engineering alone.

---

## 0. Where things stand

| Item                                               | State                                                                 | Reference                                                            |
| -------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Phase 4, migration tests                           | Closed by owner decision D38                                          | `docs/ASSURANCE_DECISIONS.md`, `docs/CRYPTO_AGILITY_PLAN.md`         |
| Phase 6, CA-rotation runbook                       | Draft merged                                                          | PR #1000, operator runbook DATABASE-CA-ROTATION (private repository) |
| Key-provider switch in `main.tf`                   | Draft merged, defaults to `local`, not applied                        | PR #1001, `infra/parmana-prod-api/main.tf`                           |
| Stage 1 organization trail                         | Merged to `main` as a draft, not applied                              | PR #1002, `infra/parmana-org-trail/`                                 |
| AWS SSO runbook                                    | Committed on `claude/kms-only-production-signing` (`80a27843`), no PR | operator runbook AWS-SSO-ACCESS (private repository)                 |
| Boot guard in code (`PARMANA_REQUIRE_KMS_SIGNING`) | Not started                                                           | Section 6                                                            |
| Production key provider                            | Confirmed by CloudTrail: production signs through KMS                 | Section 2                                                            |

PR #1002 is on `main` at `9c8cd5e1`. Confirm in GitHub that it was merged by the owner, since this document was written from the branch history only.

---

## 1. Account quota and the production member account (BLOCKED)

**Problem.** The organization is capped at one account. The applied value for "Maximum number of accounts" is 1, the AWS default is 10, and the console refuses the increase with "Unable to perform this operation. Please contact AWS Support."

**Steps**

1. Check the Support case. In the console, open **Support Center → Support cases**, and look for the **Service limit increase request** for Maximum number of accounts. Read the latest reply.
2. If there is no case, or it is closed without raising the limit, open a new case: **Create case → Service limit increase**, region **us-east-1**, service **AWS Organizations**, quota **Maximum number of accounts**, new value **10**. Use this text:

   > Account 013659367671 (management account of organization o-ue5snvmsp0) has an applied limit of 1 for Maximum number of accounts, and the default is 10. We need up to 3 member accounts: a sandbox for a KMS signing test, a production member account, and one spare. Please raise the limit to 10.

3. Once the limit is 10, create the sandbox account (section 5, step 1).

**If support refuses:** ask for the reason in writing, and ask whether the account needs payment verification or a support plan change first.

---

## 2. Production key provider (CONFIRMED, one item left to record)

**What is confirmed.** CloudTrail `Sign` events on the production key come from the assumed role `parmana-vercel-kms-signer`, the role the Vercel project assumes through OIDC. The App Runner service in `infra/parmana-prod-api/main.tf` does not exist in `ap-south-1` or `us-east-1`.

**Still to record**

- Close **CRYPTO-INVENTORY.md section 8.9 item 8** and **PROD-1** in `docs/assurance/OPEN_ITEMS.md`, with a pointer to the CloudTrail evidence. Owner action.
- Check the alias date. `alias/parmana-prod` was created 2026-11-28, but `infra/parmana-prod-signing/README.md` says applied 2026-11-13. Compare the KMS key creation time with the alias time in the console. Record the answer.

---

## 3. Root account activity (NOT DONE)

**Why.** Root was signed in from this machine. We need to know whether any root activity happened that we don't recognise. The event history covers only 90 days, and a trail (stage 1) only exists after apply.

**Steps (read-only, with `parmana-readonly`)**

1. Root API calls in the last 90 days:

   ```powershell
   aws cloudtrail lookup-events --region ap-south-1 --profile parmana-readonly --lookup-attributes AttributeKey=Username,AttributeValue=root --max-results 50 --query "Events[].[EventTime,EventName,EventSource,SourceIPAddress]" --output table
   ```

2. Root console sign-ins: the CLI accepts one lookup attribute at a time, so use the console: **CloudTrail → Event history**, filter on **User name = root**, and look for `ConsoleLogin` events.
3. Root access keys and MFA, from the credential report:

   ```powershell
   aws iam generate-credential-report --profile parmana-readonly
   $r = aws iam get-credential-report --profile parmana-readonly --query Content --output text
   [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($r)) | Select-String "^<root_account"
   ```

   The root row must show `access_key_1_active = false`, `access_key_2_active = false`, and `mfa_active = true`.

**Done when:** every root event is recognised, the root row shows no active access keys and MFA on, and the results are recorded in `docs/assurance/updates/`. If something is unrecognised, treat it as an incident and rotate the root password and MFA first.

---

## 4. Stage 1 organization trail (DRAFT MERGED, NOT APPLIED)

**Owner decisions first** (record each in `docs/ASSURANCE_DECISIONS.md`):

| Decision             | Options                     | Recommendation                                                                                |
| -------------------- | --------------------------- | --------------------------------------------------------------------------------------------- |
| `log_retention_days` | 365 or longer               | 2555 (7 years). Compliance mode cannot be shortened, so pick the longest period you'd defend. |
| `alert_email`        | Address for security alerts | A shared security mailbox, not a personal inbox                                               |
| `signer_role_name`   | The production signing role | `parmana-vercel-kms-signer`, after confirming the Vercel role name in IAM                     |

**Steps**

1. Prerequisites, once, with `parmana-admin`:

   ```powershell
   aws organizations enable-aws-service-access --service-principal cloudtrail.amazonaws.com --profile parmana-admin
   aws organizations enable-aws-service-access --service-principal access-analyzer.amazonaws.com --profile parmana-admin
   aws organizations list-aws-service-access-for-organization --profile parmana-admin --query "EnabledServicePrincipals[].ServicePrincipal"
   ```

   Both principals must appear.

2. Create `infra/parmana-org-trail/prod.tfvars` from `prod.tfvars.example`, with the real values. Do not commit it.
3. Validate and plan, from a machine that can reach the Terraform registry:

   ```powershell
   cd infra\parmana-org-trail
   terraform init
   terraform validate
   terraform plan -var-file=prod.tfvars -out=org-trail.plan
   ```

   Check the plan: bucket with `object_lock_enabled = true`, trail with `is_organization_trail = true`, nothing planned in a member account.

4. Record the `terraform validate` and `plan` output summary in `docs/assurance/updates/`.
5. Apply after the decisions are recorded: `terraform apply org-trail.plan`.
6. Confirm the SNS subscription from the email AWS sends.
7. Verify:

   ```powershell
   aws cloudtrail get-trail-status --name parmana-org-trail --profile parmana-admin --query "IsLogging"
   aws cloudtrail describe-trails --profile parmana-admin --query "trailList[].[Name,IsOrganizationTrail,IsMultiRegionTrail,LogFileValidationEnabled]" --output table
   ```

   `IsLogging` must be `true`. The trail must show organization `True`, multi-region `True`, validation `True`.

8. Test the alerts with a harmless action. For example, from the SNS console, publish a test message to `parmana-security-alerts`. Confirm the EventBridge rules are enabled. Do not sign with the production key to test.
9. Wait up to a day, then confirm the Trusted Advisor CloudTrail check is green.

**Known gaps to track:** management events only, email alerts only, bucket in the management account until stage 2.

---

## 5. Phase 3 KMS run in a sandbox (BLOCKED by section 1)

**Steps, once the quota is 10**

1. Create the sandbox member account, with the admin profile and a unique email address (for example a plus address of an existing mailbox):

   ```powershell
   aws organizations create-account --email "SANDBOX_EMAIL" --account-name "parmana-sandbox" --profile parmana-admin
   aws organizations describe-create-account-status --create-account-request-id "REQUEST_ID" --profile parmana-admin
   ```

   Wait for `SUCCEEDED`. Copy the new account ID.

2. In IAM Identity Center, assign `pavan` to the sandbox account with `AdministratorAccess`. Create a profile with `aws configure sso`, named `parmana-sandbox`.
3. Create the Ed25519 key and alias:

   ```powershell
   aws kms create-key --region ap-south-1 --key-spec ECC_NIST_EDWARDS25519 --key-usage SIGN_VERIFY --description "parmana sandbox signing" --profile parmana-sandbox --query KeyMetadata.KeyId --output text
   aws kms create-alias --region ap-south-1 --alias-name alias/parmana-sandbox --target-key-id KEY_ID --profile parmana-sandbox
   ```

4. Sign and verify once:

   ```powershell
   "parmana kms check" | Set-Content -NoNewline msg.txt
   aws kms sign --region ap-south-1 --key-id alias/parmana-sandbox --message-type RAW --signing-algorithm ED25519_SHA_512 --message fileb://msg.txt --query Signature --output text --profile parmana-sandbox > sig.b64
   ```

   Verify the signature with `aws kms verify` using the same algorithm, and record the result.

5. Record the run in `docs/ASSURANCE_RESULTS.md` as a dated entry, using the template there. Include the commands and the outputs actually observed.
6. Schedule the key for deletion when done: `aws kms schedule-key-deletion --key-id KEY_ID --pending-window-in-days 7 --profile parmana-sandbox`.

**Phase 3 remains open** until the real-KMS run is recorded and the owner closes KM-1 and KMS-1 with a decision.

---

## 6. Boot guard in code: `PARMANA_REQUIRE_KMS_SIGNING` (NOT STARTED)

**Why.** Once production is confirmed on KMS, nothing in the code stops a future deploy from falling back to local key files. This adds an opt-in check that refuses to start production in that case.

**Rules when `PARMANA_REQUIRE_KMS_SIGNING=true`**

1. `KEY_PROVIDER` must be `aws-kms`.
2. `PARMANA_SIGNING_KEY_ID` must be set and start with `alias/`.
3. `PARMANA_KEY_MATERIAL_JSON`, if set, must not contain a `default` entry. The `gateway` entry must stay: the gateway attestation key stays local under `aws-kms` (ADR-0009). Removing the whole variable would break startup.
4. The key directory must not contain `default.private.pem`.

**Files to change**

- `packages/shared/src/config/KmsOnlySigning.ts`: new pure function `kmsOnlySigningViolations(env, keyDirectoryFiles)`, returning messages that never include key contents. Export it from `packages/shared/src/config/index.ts`.
- `packages/api/src/bootstrap/assertKmsOnlySigning.ts`: new. Reads the key directory with `readdirSync`, treats a missing directory as empty, and throws listing the violations.
- `packages/api/src/startServer.ts`: call it before `assertSigningKeyMaterialConfigured()` (around line 88).
- `packages/shared/src/config/Doctor.ts`: add a `checkKmsOnlySigning` check with the same rules, and warn in production when the flag is unset. Add `PARMANA_REQUIRE_KMS_SIGNING` to `KNOWN_PARMANA_SETTINGS`, or the Doctor reports it as a typo.
- Tests: `packages/shared/tests/unit/kms-only-signing.test.ts`, covering each rule, the flag off, and a valid production configuration.
- Documentation: add the variable to operator runbook ENV-VARIABLE-REFERENCE (private repository).

**Verification**

- Targeted tests first, then the repo's full checks (`npm run check`).
- Confirm the Doctor passes with the Vercel production values from section 7 and fails on a copy that still has the `default` entry.

**Owner action:** set `PARMANA_REQUIRE_KMS_SIGNING=true` in Vercel production only after the code is deployed and section 7 is done.

---

## 7. Vercel production environment (NOT DONE)

**Goal.** Production uses KMS for the classical key and holds no copy of that key.

**Steps**

1. Record non-secret values in the Vercel dashboard (project `parmana-api-real`, Production). Send the names and non-secret values to the owner, with secrets redacted:
   - `KEY_PROVIDER` (should be `aws-kms`)
   - `PARMANA_SIGNING_KEY_ID` (should be `alias/parmana-prod`)
   - `AWS_REGION` (should be `ap-south-1`); the screenshot filter showed it may be missing
   - Whether `AWS_ACCESS_KEY_ID` or `AWS_SECRET_ACCESS_KEY` exist. They should not.
2. Check `PARMANA_KEY_MATERIAL_JSON` by its key names only. Do not paste its contents anywhere. Locally, with the JSON saved to a file you control:

   ```powershell
   Get-Content keymaterial.json -Raw | ConvertFrom-Json | Get-Member -MemberType NoteProperty | Select-Object -ExpandProperty Name
   ```

   The output should list `default` and `gateway`. Delete the local file afterwards.

3. Owner decision: remove the `default` entry. Then create a new value with only the `gateway` entry, and update it in Vercel. Test it in a Vercel preview deployment before production.
4. Set `KEY_PROVIDER=aws-kms`, `PARMANA_SIGNING_KEY_ID=alias/parmana-prod` and `AWS_REGION=ap-south-1` in production, if they are not already.
5. Redeploy production and check `/ready`. Then run one real signing flow and confirm a new `Sign` event appears in CloudTrail from the signer role.
6. Once section 6 is deployed, set `PARMANA_REQUIRE_KMS_SIGNING=true`.

**Rollback:** keep the previous deployment available in Vercel. Restore the previous variable values and redeploy.

---

## 8. Stale App Runner stack (NOT DONE)

**Why.** `infra/parmana-prod-api/` describes a service that does not exist. Its `KEY_PROVIDER = "local"` is misleading.

**Steps**

1. Find what refers to it:

   ```powershell
   git grep -n "parmana-prod-api" -- docs infra scripts
   ```

2. Update the references, notably operator runbook DATABASE-CA-ROTATION (private repository) and `docs/internal/crypto/CRYPTO-INVENTORY.md` section 8.9.
3. Move the stack to `infra/archive/parmana-prod-api-apprunner/` with `git mv`, and add a README stating that it was never deployed in this account, why it was archived, and the date.
4. Confirm the Dockerfile and `docker/rds/` are still used by Vercel or a local build. Keep them if they are.

Get the owner's confirmation before moving anything.

---

## 9. Database TLS and multi-AZ (OWNER DECISIONS)

**9a. `DATABASE_URL` mode.** Production `DATABASE_URL` says `sslmode=require` (`infra/parmana-prod-database/main.tf` line 156). With the CA set, the pool ignores that setting and verifies the certificate, so the effective mode is verify-full. Changing the text to `verify-full` removes the ambiguity.

- Owner decision: yes or no.
- If yes: update the Secrets Manager secret `parmana/prod/database-url`, change only `sslmode`, redeploy, check `/ready`.

**9b. Multi-AZ and Performance Insights.** The Trusted Advisor checks report the production RDS instance is single-AZ with Performance Insights and Enhanced Monitoring off.

- Owner decision: multi-AZ is a cost and availability decision.
- If yes: schedule a window. Enabling multi-AZ applies online but can add a failover pause.

  ```powershell
  aws rds modify-db-instance --region ap-south-1 --db-instance-identifier DB_ID --multi-az --apply-immediately --profile parmana-admin
  ```

  Replace `DB_ID` with the instance identifier. Use `parmana-admin`, since it changes the database.

---

## 10. Access Analyzer findings (NOT DONE)

Trusted Advisor reports the external access check red across 18 resources.

**Steps**

1. Once the organization analyzer exists (section 4), list findings:

   ```powershell
   aws accessanalyzer list-findings-v2 --region ap-south-1 --analyzer-arn ANALYZER_ARN --profile parmana-readonly
   ```

2. For each finding, either fix the resource policy or archive it with a recorded reason. Each archive needs an owner-signed reason in the update record.

---

## 11. Decisions and records (OWNER)

Record in `docs/ASSURANCE_DECISIONS.md` as proposed, then accepted by the owner:

- Production classical signing is KMS-only, with post-quantum signing held in Secrets Manager (D32 rule 7, D34).
- The stage 1 trail parameters (section 4).
- The boot guard rule (section 6).

Then update:

- `docs/assurance/OPEN_ITEMS.md`: close PROD-1 and KM-1 when the evidence exists.
- `docs/internal/crypto/CRYPTO-INVENTORY.md` section 8.9: close item 8.
- `docs/CRYPTO_AGILITY_PLAN.md`: phase status changes are owner decisions only.

---

## 12. Other crypto agility items (OWNER)

| Phase | Open item                                                                                                   | Who         |
| ----- | ----------------------------------------------------------------------------------------------------------- | ----------- |
| 0     | Confirm D32 governs, and check the overview page cross-reference                                            | Owner       |
| 1     | Trace the 8.7 items: the secrets provider and `PARMANA_KEY_MATERIAL_JSON` routes. Finish the 8.6 hash grep. | Engineering |
| 2     | Decide whether version 1 authorizations are an accepted residual or must be migrated                        | Owner       |
| 5     | Choose the trusted timestamp source, or record it as an open risk                                           | Owner       |

---

## 13. CodeBuild quota (SEPARATE, OWNER DECISION)

A Support case for "Concurrently running builds for Linux/Small" (quota L-9D07B6EF, CodeBuild, ap-south-1, 0 to 1) was drafted. The AI-written reasoning in that case was not verified.

- Decide whether CodeBuild is on the production path. If not, withdraw the case.
- If it is, submit the case and record the answer.

---

## 14. Stage 2: log archive and production member accounts (PLANNED)

Depends on section 1.

1. Create a log-archive member account. Move the bucket and KMS key into it, through a new stack, not by editing stage 1 in place.
2. Create a production member account. Move the signing key, its alias, and the signer role into it.
3. Update the trail, EventBridge rules and the signer role ARN in `infra/parmana-org-trail/` and in Vercel.
4. Keep the management account free of workloads.

Plan this as a dated migration with its own decision record.

---

## 15. Branch and PR housekeeping

- `claude/kms-only-production-signing` holds the AWS SSO runbook (`80a27843`) with no PR. Open a PR, or move the commit onto `main` through this branch.
- `claude/prod-key-provider-draft`, `claude/vigilant-euler-x04vcb`, `claude/org-trail-stage1` are merged. Delete them when convenient.
- This document is on `claude/pending-work-doc`.
