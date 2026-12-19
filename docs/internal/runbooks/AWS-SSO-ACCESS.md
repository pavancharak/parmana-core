# AWS access from the command line (SSO profiles)

**Purpose:** How an operator gets AWS CLI access to the Parmana account without using the root user. Covers the one-time setup of the read-only and admin profiles, and which profile to use for which task.

**Rule:** Do not use `aws login` or the root user for CLI work. `aws login` can set the default profile to root credentials. If that happens, run `aws logout` and set up the SSO profiles below.

---

## 1. Values you need

| Value           | Where to find it                                                                                 | Note                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| SSO start URL   | IAM Identity Center, **Settings**, **AWS access portal URL** (the IPv4 `awsapps.com/start` form) | Not a secret, but do not commit it. Keep it in the operator's notes. |
| SSO region      | `ap-south-1`                                                                                     | Where Identity Center is configured.                                 |
| Account ID      | AWS Organizations, or the account selector in the portal                                         | Production is in the management account.                             |
| Permission sets | IAM Identity Center, **Permission sets**                                                         | `ReadOnlyAccess` (checks) and `AdministratorAccess` (admin tasks).   |

Identity Center is configured in **Asia Pacific (Mumbai), ap-south-1**. Administer it from that region, not from N. Virginia.

---

## 2. One-time setup

Run `aws configure sso` twice, once for each profile. Use the same SSO session name both times, so the browser sign-in is shared.

### 2a. Read-only profile (daily checks)

```powershell
aws configure sso
```

| Prompt                  | Answer                                   |
| ----------------------- | ---------------------------------------- |
| SSO session name        | `pavan` (or your own name)               |
| SSO start URL           | the AWS access portal URL from section 1 |
| SSO region              | `ap-south-1`                             |
| SSO registration scopes | press Enter (default)                    |
| Browser                 | approve the device                       |
| Account                 | the Parmana account ID                   |
| Role                    | `ReadOnlyAccess`                         |
| Default client region   | `ap-south-1`                             |
| Output format           | `json`                                   |
| Profile name            | `parmana-readonly`                       |

Check it:

```powershell
aws sts get-caller-identity --profile parmana-readonly
```

The ARN must contain `assumed-role/AWSReservedSSO_ReadOnlyAccess_`. It must not contain `:root`.

### 2b. Admin profile (account creation and one-off setup only)

```powershell
aws configure sso
```

Same answers as 2a, except:

| Prompt       | Answer                |
| ------------ | --------------------- |
| Role         | `AdministratorAccess` |
| Profile name | `parmana-admin`       |

Check it:

```powershell
aws sts get-caller-identity --profile parmana-admin
```

---

## 3. Which profile for which task

| Task                                         | Profile                                 |
| -------------------------------------------- | --------------------------------------- |
| Reading App Runner, KMS, CloudTrail, IAM     | `parmana-readonly`                      |
| Creating an AWS Organizations member account | `parmana-admin`                         |
| Creating or aliasing a KMS key               | `parmana-admin` (in the target account) |
| Anything touching production data or keys    | Needs an owner decision first           |

Use the admin profile only for the task it was opened for, then stop using it.

---

## 4. Signing in again

Sessions expire. When a command reports `Your session has expired`, run:

```powershell
aws sso login --profile parmana-readonly
```

or the matching admin profile name. Do not use `aws login`.

---

## 5. Signing out

```powershell
aws logout
```

This clears cached login credentials for the default profile. For SSO profiles, also sign out of the browser portal session when you finish.

---

## 6. Creating the sandbox account (Phase 3 KMS run)

This creates a member account for the Phase 3 KMS run in the crypto agility plan. It does not touch production.

1. Pick an email address that no AWS account uses. A plus address of an existing mailbox works, for example `name+parmana-sandbox@example.com`. Record the address in the owner's notes, not in this file.
2. Create the account with the admin profile:

   ```powershell
   aws organizations create-account --email "SANDBOX_EMAIL" --account-name "parmana-sandbox" --profile parmana-admin
   ```

3. Check the request until it reports `SUCCEEDED`:

   ```powershell
   aws organizations describe-create-account-status --create-account-request-id "REQUEST_ID" --profile parmana-admin
   ```

4. Assign `pavan` to the new account with `AdministratorAccess` in IAM Identity Center, then create a profile for it with `aws configure sso`.

Member accounts incur no charge themselves. Charges come from resources in them, such as a KMS key (about USD 1 per month) and signing requests. Delete the sandbox key after the run.

---

## 7. Notes

- The root user is for account-level tasks only (billing, Identity Center enablement). Enable MFA on it, and do not use it for CLI work.
- Keep the SSO start URL and the account e-mails out of commits. This file uses placeholders on purpose.
