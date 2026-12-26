# Parmana: status, remaining work and how to finish it

Status as of 2026-11-07. Repository: `pavancharak/parmana-core`. Companion repositories: `parmana-verifier` and `parmana-connect`.

This page replaces the 2026-11-05 version. The gap table now lives in `VERIFICATION-GAPS.md` and `REMAINING-WORK.md`.

## 1. Where things stand

### Merged to `main` on 2026-11-07

| PR               | What it does                                                                                                                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #483             | A request that omits a fact the decision depends on is refused. The evaluation method version is now `"2"`.                                                                                    |
| #484, #486, #488 | Docs: claims, gaps, runbooks, the Node 24.22.2 pin and the startup check.                                                                                                                      |
| #485             | CI pinned to Node 24.22.2, the version the Docker production images run.                                                                                                                       |
| #487             | The server refuses to start when its bundled certificate store holds none of the four listed distrusted roots.                                                                                 |
| #489             | `engines.node` is `24.x`. A test fails if the Node major version disagrees across `package.json`, CI and the Dockerfile.                                                                       |
| #490             | Generator for schema v3 verifier fixtures, signed by the server's own signing code.                                                                                                            |
| #491             | The Python and TypeScript SDKs verify schema v3 hybrid records (Ed25519 and ML-DSA-65). Python needs `cryptography` 47 or later; TypeScript needs Node 24 or later. Schema v3 rollout runbook. |
| #492             | Key-delivery design, and the gate on the schema v3 Preview test.                                                                                                                               |

### Open

- **parmana-core #493:** option A, which loads key material from Secrets Manager at startup, and the removal of Fly. Ready for review. The preflight passed on Node 24.22.1 (3,560 tests).

### Verifier and connect

- `parmana-verifier`: PRs #33 and #34 are merged. Two commits are on the branch but not in `main`: a server-signed schema v3 vector with its test, and Python tests for the server-signed hybrid record. They need a new PR.
- `parmana-connect`: PR #48 is merged.

### Closed on 2026-11-07

- parmana-core #451 (decided: refusal names the missing facts, no separate outcome) and #279 (duplicate of #421).
- parmana-verifier #28 (ML-DSA-65 checks, merged in PR #31).

### Still open on purpose

- parmana-core #291: turn schema v3 on in the server. The SDK readers are done.
- parmana-verifier #27: waits on #291.

## 2. Decisions

- **Production moves its signing keys to option A on 10 November 2026.** Recorded in operator runbook KEY-DELIVERY (private repository).
- **Secret manager for option A: AWS Secrets Manager.**
- **Production runs on Vercel.** Fly is removed.
- **Node version: 24.x everywhere.** The Vercel project currently shows 26.x through a dashboard override, which must be changed.
- **Schema v3 is turned on Preview first, production later, as separate decisions.** The gate is in operator runbook SCHEMA-V3-ROLLOUT (private repository).
- **No ML-DSA-65 private key goes into an environment variable** for the schema v3 Preview test, unless the owner accepts that exposure in writing.

## 3. What remains, in order

### 3.1 Merge the open pull requests (owner)

1. Review and merge parmana-core #493.
2. Open and merge a PR for the two verifier commits on `claude/new-session-ml5hdm`.

### 3.2 Set Vercel's Node version to 24.x (owner, dashboard)

1. In the Vercel dashboard, open the production project, then Settings, then Build and Deployment, then Node.js Version.
2. Select `24.x` and click Save.
3. Redeploy `main`. The Hobby plan's daily deploy limit may block this until it resets.
4. Check the new production deployment's Runtime Settings, and confirm `/health` responds.
5. Check that the build log's first lines show `Using Node.js 24.x.y`.

### 3.3 Let Vercel read the key secret (owner, then verify)

Option A authenticates with the server's Vercel OIDC identity. This is not set up yet.

1. In AWS, create an IAM role that trusts Vercel's OIDC provider for this project. Allow `secretsmanager:GetSecretValue` on one secret only.
2. On the Vercel project's environment, set `AWS_REGION` and `AWS_ROLE_ARN`. These are not secrets.
3. Create the secret in Secrets Manager, with the JSON shape that `PARMANA_KEY_MATERIAL_JSON` uses: `{ "<keyId>": { "privateKeyPem": "...", "publicKeyPem": "..." } }`.
4. On Preview only, set `PARMANA_KEY_MATERIAL_SECRET` to the secret's name or ARN, and `PARMANA_SECRETS_PROVIDER` to `aws-secrets-manager`. Redeploy Preview. Check that `/health` responds. Never read the secret's value into a chat or a log.

### 3.4 Option A: Preview, then production by 10 November 2026 (owner decides, then verify)

1. Preview: the steps in 3.3 step 4. Check that the server starts, writes the key files, and signs.
2. Production, by 10 November 2026: set the same two variables on Production, redeploy `main`, and check `/health`.
3. After the secret path has run cleanly on Production, remove `PARMANA_KEY_MATERIAL_JSON` from Production.
4. Rotate the keys, since they have been in an environment variable. Follow the steps in operator runbook KEY-DELIVERY (private repository).

### 3.5 Schema v3 on Preview (owner sets the values, then verify records)

This starts only after 3.3 and 3.4 have run on Preview, or once the owner has accepted the exposure in writing. See the gate in operator runbook SCHEMA-V3-ROLLOUT (private repository).

1. Load the ML-DSA-65 key through option A, not an environment variable.
2. On Preview only, set `CRYPTO_MODE=hybrid`, `PRIMARY_SIGNATURE_PROVIDER=ed25519`, `SECONDARY_SIGNATURE_PROVIDER=ml-dsa-65`, `PARMANA_VERIFICATION_SECONDARY_KEY_ID`, leave `HYBRID_SCHEMA_VERSION` unset (the default is 3).
3. Redeploy Preview. Create one trust record. Check that it has `schemaVersion: 3` and two signatures.
4. Verify it with the TypeScript and Python SDKs. Expect `valid: true` and `coverage: "full"`. Add a field to a copy: both must report `valid: false`.
5. Watch Preview's logs for signing errors over a day.

### 3.6 Schema v3 on Production (separate decision, owner)

Only after 3.5 has run cleanly. Follow the Production steps in operator runbook SCHEMA-V3-ROLLOUT (private repository).

Rollback: unset `HYBRID_SCHEMA_VERSION` and `CRYPTO_MODE`, then redeploy.

### 3.7 Older review decisions (owner)

These are tracked outside this repository. Each needs an owner decision:

- The periodic policy-integrity check logs a mismatch but lets execution continue. Recommended: fail closed.
- Row-level security is enabled on many tables, but most have no policy. Recommended: first confirm where the service credential is held, then write policies.
- The leads table stores email with no stated retention. Needs the retention period and purpose.
- One shared bearer token is used for all MCP clients. Recommended: per-client tokens.
- The signed authorization does not name the connector. Recommended: a planned, coordinated upgrade.

### 3.8 Outside these repositories

- Security reports are with the maintainers.
- G-133: there has been no live run between parmana-core and parmana-connect. Needs a public HTTPS endpoint for the connector.
- G-134: the production connector key is not pinned. Code now requires the pin while release-only is on (2026-11-25, parmana-connect branch `claude/g-134-pin-connector-key`). Needs its fingerprint confirmed through a second channel and set on the deployed connector.

### 3.9 Long-term verifiability of evidence (owner decides, then engineering)

Requirement: Parmana evidence remains verifiable for as long as it is renewed before each algorithm it relies on is deprecated. No scheme can keep a signature provable after its algorithm breaks, so renewal before the break is the requirement, not a one-time setup. Design: `docs/internal/designs/VERIFIER-POLICY.md`. Decisions: `docs/internal/decisions/DECISION-CRYPTO-MODE-DEFAULT.md` (CRYPTO-D1).

Owner decisions, in order:

1. Policy key custody: a dedicated offline key on a hardware token, with one named second custodian (VERIFIER-POLICY section 7, question 1).
2. Timestamp authority: a commercial RFC 3161 service, with its certificate pinned in the policy (question 2).
3. Old-record handling: judge records by signing time, and report "signed before phase N, no independent time" rather than "invalid" (question 6).
4. Timestamp every record (question 10).

Engineering, after the decisions above:

1. Verifier policy file, read by both verifiers, signed and checked in CI (VERIFIER-POLICY sections 2 and 5).
2. Trusted timestamp token (RFC 3161) on every record at signing time, and its verification.
3. Renewal of the timestamp chain before each deprecation date, with the verification metadata kept with each record (algorithm, parameters, public key, hash algorithm, policy version).
4. Deadlines in the policy file, and a Doctor check that fails on any record past its renewal deadline.
5. Hash agility: a renewal can switch the hash algorithm without changing the evidence format.

Not started. There are no timestamps, no renewal and no deadlines in the code today.

## 4. Checking the repository

```bash
npm ci
npm run build
npx vitest run
```

- Run the tests under the official Node 24.22.x build, with it first on `PATH`. After switching Node versions, rebuild native modules: `npm rebuild re2`.
- Python SDK, from `python/`: `pytest` (skip the live-server tests unless a server is running), `ruff check .`, `black --check .`, `mypy`.
- Before each commit, the pre-commit hook runs the full preflight. If it fails, fix the cause. Do not bypass the hook.

## 5. Known limits

- The Python live-server tests and the quickstart example need a running server, so they are not run here.
- Three TypeScript test files are empty placeholders (`HealthApi`, `ParmanaClient`, `PolicyApi`). This predates today's work.
- Option A is tested with a fake secrets provider. It has not been run against AWS Secrets Manager.
- Whether Vercel's OIDC role can read the secret is not yet verified.

## 9. Update 2026-11-21: key management

- **Built, not verified against AWS:** a KMS primary for hybrid signing behind `PARMANA_HYBRID_KMS` (F25). **Partly verified:** the ml-dsa-65 secondary key from Secrets Manager (F26), in a test account only.
- **Infrastructure:** `infra/parmana-prod-signing/main.tf` adds the secret, its KMS key and its read policy. Applied to the test account only; production not applied (PROD-1). See PR #760.
- **Owner decisions open:** KM-1 (lift the hybrid + KMS refusal by default, after a real run) and KM-2 (confirm the secret's readers). Recorded in `docs/assurance/OPEN_ITEMS.md`.

## 10. Update 2026-11-21: test account run

- The Terraform stack in `infra/parmana-test-signing` was applied in a separate test account. Production was not applied.
- The server role read the test secret from EC2, and the stored key is ML-DSA-65. Full record: operator runbook TEST-ACCOUNT-SECRET-CHECK (private repository).
- A key of unknown origin was stored in the test secret and then removed (F27). The store script now generates a fresh key every time.
- Open: PROD-1 (production state and production key, owner), and CLEAN-1 (terminate the check instance, delete the runner's access key, and related cleanup).
