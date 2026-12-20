# Organization trail (stage 1)

**Status:** Draft. Not applied. Reviewed by reading only; `terraform validate` needs the provider registry, which was not reachable where it was drafted.

**Purpose:** One CloudTrail trail for the whole AWS Organization, with tamper-resistant storage and alerts for the events that matter for signing and for root use. It answers Trusted Advisor's "AWS CloudTrail Management Events Logging" check and crypto agility plan item 5 (detection).

**Where it runs:** the management account only. Stage 2 moves the bucket and key into a log-archive member account once the account quota is raised. Nothing in this stack depends on that move, so stage 2 is a planned migration, not a rewrite.

---

## What the stack creates

| Resource                                                   | Purpose                                                                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Organization trail                                         | All regions, all member accounts, management events, log file validation on                                                    |
| S3 bucket                                                  | Object Lock in compliance mode, versioned, no public access, TLS only, KMS-encrypted, `prevent_destroy`                        |
| KMS key and alias `alias/parmana-org-trail`                | Encrypts the logs. Separate from the signing key. Rotation on                                                                  |
| SNS topic `parmana-security-alerts` and email subscription | Alert destination                                                                                                              |
| EventBridge rules                                          | Root API use, root console sign-in, KMS `Sign` by any principal other than `parmana-vercel-kms-signer`, trail or key tampering |
| IAM Access Analyzer (organization type)                    | External access findings across member accounts                                                                                |

---

## Decisions for the owner before apply

1. **Retention (`log_retention_days`).** Compliance mode cannot be shortened by anyone, including root, until the retention expires. The default is 365 days. Confirm it, or choose a longer period, before the first apply. Changing the mode later means a new bucket.
2. **Alert address (`alert_email`).** The recipient must confirm the SNS subscription from the email AWS sends.
3. **Signer role name.** The default `parmana-vercel-kms-signer` must match the production signing role. If the role changes, update `signer_role_name` or the `unexpected_kms_sign` rule will alert on every real signature.

---

## Prerequisites (once, in the management account)

Run these with the admin profile. They enable trusted access that the organization trail and the analyzer need. They don't change any member account.

```powershell
aws organizations enable-aws-service-access --service-principal cloudtrail.amazonaws.com --profile parmana-admin
aws organizations enable-aws-service-access --service-principal access-analyzer.amazonaws.com --profile parmana-admin
```

Check the result:

```powershell
aws organizations list-aws-service-access-for-organization --profile parmana-admin --query "EnabledServicePrincipals[].ServicePrincipal"
```

Both principals must appear in the output.

---

## Apply

Run from this folder, with `prod.tfvars` created from `prod.tfvars.example`:

```powershell
terraform init
terraform validate
terraform plan -var-file=prod.tfvars -out=org-trail.plan
```

Read the plan. Check that:

- The bucket shows `object_lock_enabled = true`.
- The trail shows `is_organization_trail = true` and `is_multi_region_trail = true`.
- Nothing is planned for a member account.

Then apply only after the owner decisions above are recorded:

```powershell
terraform apply org-trail.plan
```

Confirm the SNS subscription email.

---

## Verify

```powershell
aws cloudtrail get-trail-status --name parmana-org-trail --profile parmana-admin --query "IsLogging"
aws cloudtrail describe-trails --profile parmana-admin --query "trailList[].[Name,IsOrganizationTrail,IsMultiRegionTrail,LogFileValidationEnabled]" --output table
```

- `IsLogging` must be `true`.
- The trail must show organization `True`, multi-region `True`, validation `True`.

Then check the alerts with a harmless test. Send yourself a test message from the SNS console, and confirm the EventBridge rules show as enabled. Don't test by actually signing with the production key.

Trusted Advisor's CloudTrail check may take up to a day to refresh.

---

## Known limits

- **Management events only.** Data events, such as S3 object reads, are not logged. KMS `Sign` is a management event, so the signing alert works without data events.
- **Email alerts only.** Add a paging target later, if the owner wants one.
- **The bucket is in the management account.** This is the stage 1 compromise. Stage 2 moves it to a log-archive account, where the management account can't change the logs.
- **No CloudWatch Logs group.** Alerts come from EventBridge, which can't match on a changing session name in a CloudWatch filter. Add a Logs group later if you need querying.
- **Access Analyzer findings still need review.** The analyzer only reports. Someone must archive or fix each finding with a recorded reason.

---

## Rollback

Stopping the trail with `aws cloudtrail stop-logging --name parmana-org-trail` fires the tampering alert, so record the reason when you do it. Destroying the stack is blocked by `prevent_destroy` on the bucket. Stored logs stay in place until their Object Lock retention expires, by design.
