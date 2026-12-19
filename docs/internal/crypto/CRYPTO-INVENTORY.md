# Cryptographic dependency inventory

- **Date:** 2026-12-04
- **Reference:** CRYPTO-D2 (`docs/internal/decisions/DECISION-ML-DSA-IDENTIFIER.md`), P0 item "document every cryptographic dependency" (`docs/internal/crypto/ML-DSA-65.md` and the post-quantum plan)
- **Scope:** parmana-core on `claude/festive-bohr-otoz4a`, and the verifier at `parmana-verifier` on `claude/ml-dsa-fips-names` (PR #50)
- **Method:** read from the code with `grep` and the package manifests on the date above. Each claim names the file it comes from. Anything not checked is listed under "Not inventoried".

## 1. Algorithms

| Name in code (signed identifier) | Standard or origin                                       | Role                                                                                                                              | Status                                                                                                                                     | Where                                                                                                                   |
| -------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `ed25519`                        | RFC 8032                                                 | Default primary signature. Signs Execution Trust Records and receipts.                                                            | Implemented, default                                                                                                                       | `packages/crypto/src/providers/signature/Ed25519SignatureProvider.ts`; `python/parmana/crypto/offline_verifier.py`      |
| `ml-dsa-65`                      | FIPS 204 ML-DSA-65 (security category 3)                 | Optional primary (`CRYPTO_MODE=single`) or secondary (`CRYPTO_MODE=hybrid`) signature. Renamed from `dilithium3` under CRYPTO-D2. | Implemented. Needs Node 24+ with OpenSSL 3.5+ (`packages/crypto/src/support/MlDsaSupport.ts`). Not supported under `KEY_PROVIDER=aws-kms`. | `packages/crypto/src/providers/signature/Dilithium3SignatureProvider.ts` (class name kept); verifiers in both languages |
| `ml-dsa-87`                      | FIPS 204 ML-DSA-87                                       | Removed from `SignatureAlgorithms`. Not implemented.                                                                              | `CryptoAlgorithms.ts` (removed); config refuses it as invalid                                                                              | `CryptoAlgorithms.ts`                                                                                                   |
| `ecdsa-p256`                     | FIPS 186 ECDSA P-256                                     | Removed from `SignatureAlgorithms`. Not implemented.                                                                              | `CryptoAlgorithms.ts` (removed); config refuses it as invalid                                                                              | `CryptoAlgorithms.ts`, `ConfigValidation.ts`                                                                            |
| `slh-dsa-sha2-128s`              | FIPS 205 SLH-DSA-SHA2-128s (renamed from `sphincs-plus`) | Removed from `SignatureAlgorithms`. Not implemented.                                                                              | `CryptoAlgorithms.ts` (removed); config refuses it as invalid                                                                              | `CryptoAlgorithms.ts`                                                                                                   |

Signature algorithm names are fixed by CRYPTO-D2. Only `ed25519` and `ml-dsa-65` can be configured to sign.

## 2. Hashes and commitments

| Use                                                                                                                         | Algorithm            | Where                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Canonical record hash (integrity core), receipt hash, trust-record hash                                                     | SHA-256              | `createHash("sha256")` at 12 sites in `packages/crypto/src`; `python/parmana/crypto` uses `cryptography.hazmat.primitives.hashes.SHA256` |
| Large-message commitment for Ed25519 signatures under KMS (messages over the 4096-byte RAW limit, `SignatureCommitment.ts`) | SHA-512              | `packages/crypto/src/SignatureCommitment.ts`                                                                                             |
| Removed hash names (no implementation)                                                                                      | `sha3-512`, `blake3` | Removed from `HashAlgorithms`; config refuses them as invalid                                                                            |

The 12 sites above are only in `packages/crypto/src`. Section 8 lists SHA-256 and HMAC uses elsewhere (`packages/policy/src` and `packages/api/src`).

SHA-256 is not changed by the post-quantum work. It stays the integrity hash, and the signatures are separate from it.

## 3. Libraries and runtime

| Dependency                        | Version constraint                                                 | Used for                                                                | Source                                                      |
| --------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------- | ----------------------------------------------------------- |
| Node `node:crypto`                | Node 24 or later with OpenSSL 3.5 or later for ML-DSA              | Ed25519, ML-DSA-65, SHA-2, PEM handling                                 | `packages/crypto/src/support/MlDsaSupport.ts`               |
| Python `cryptography`             | core pins `>=47.0.0`; verifier pins `>=48.0.0`                     | Ed25519 and `MLDSA65PublicKey` in the Python offline verifier           | `python/pyproject.toml`; verifier `python/pyproject.toml`   |
| `@aws-sdk/client-kms`             | see `packages/crypto/package.json`                                 | Primary Ed25519 signing under `KEY_PROVIDER=aws-kms`                    | `packages/crypto/package.json`                              |
| `@aws-sdk/client-secrets-manager` | see `packages/crypto/package.json` and `packages/api/package.json` | Secondary ML-DSA-65 private key under `PARMANA_SECONDARY_KEY_SECRET_ID` | `packages/crypto/package.json`, `packages/api/package.json` |

### Finding: Python `cryptography` pin is too low for ML-DSA

Core's Python package pins `cryptography>=47.0.0`, and it imports `MLDSA65PublicKey`. The verifier's README and `pyproject.toml` say ML-DSA-65 needs `cryptography` 48.0.0 or later. If that is right, a core install that resolves to 47 cannot check ML-DSA-65 signatures. This is not fixed here. It needs a decision on the pin, and a test run on 47 to confirm the failure.

## 4. Key custody

| Key                                                     | Algorithm          | Stored in                                                                                                              | Read by        | Notes                                                                                                                       |
| ------------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Primary (default `default`)                             | Ed25519            | Local PEM (`PARMANA_KEY_DIR`), or AWS KMS with `ECC_NIST_EDWARDS25519` and `ED25519_SHA_512`                           | Signing server | KMS signs `RAW` messages up to 4096 bytes. Larger messages use the fixed-size commitment above.                             |
| Secondary (`default-secondary`)                         | ML-DSA-65          | Local PEM, or AWS Secrets Manager (`PARMANA_SECONDARY_KEY_SECRET_ID`)                                                  | Signing server | KMS has no ML-DSA key spec, so ML-DSA-65 is refused with KMS as the key provider (`assertSigningKeyMaterialConfigured.ts`). |
| Verification public keys                                | Ed25519, ML-DSA-65 | Trust file, plus JWKS at `/.well-known/jwks.json`                                                                      | Verifiers      | Trust files name each key's algorithm, which the verifiers check.                                                           |
| Inbound decision keys (primary and ML-DSA-65 secondary) | Ed25519, ML-DSA-65 | `PARMANA_KEY_MATERIAL_JSON` (environment variable holding PEM private keys), read in `packages/api/src/startServer.ts` | Signing server | Not covered by the table above. Used only when `INBOUND_AUDIENCE` is set. Startup fails if the secondary key is missing.    |

The Terraform stacks for both are in `infra/parmana-prod-signing` and `infra/parmana-test-signing`. The secret description was changed to `ml-dsa-65` on 2026-12-04. Nothing else in the stack was changed.

## 5. Renames applied

| Old                                            | New         | Repos                                                                       |
| ---------------------------------------------- | ----------- | --------------------------------------------------------------------------- |
| `dilithium3`                                   | `ml-dsa-65` | core (code, tests, fixtures, config, scripts, live docs), verifier (PR #50) |
| `dilithium5`                                   | `ml-dsa-87` | core (name only), verifier (not added: no implementation)                   |
| `ml-dsa-65` as an input alias for `dilithium3` | removed     | core (`ConfigValidation.ts`)                                                |

Historical records that still say `dilithium3` are left as written: `docs/audit/**`, `docs/assurance/evidence/**`, `docs/internal/handovers/**`, `docs/internal/decisions/**`, the portal findings, the changelog and the dated status note.

## 6. Open items

1. **Python `cryptography` pin** (section 3): **resolved.** Core now requires `cryptography>=48.0.0`. On 47, ML-DSA-65 signing fails with `UnsupportedAlgorithm`; on 48 it works. Core's Python suite passes on 48 (213 tests, with Node 24 on the PATH).
2. **SLH-DSA parameter set: resolved.** The name `slh-dsa-sha2-128s` is removed from the enum. It has no implementation.
3. **`ml-dsa-87`:** removed from the enum (no implementation). Re-adding it needs an implementation, test vectors and a decision.
4. **KMS and ML-DSA:** the KMS path cannot use ML-DSA-65 (gap L2 in `ML-DSA-65.md`).
5. **Verifier release:** core must not issue `ml-dsa-65` until `parmana-verifier` is released (PR #50 is open).
6. **Gitleaks pattern: resolved.** The `dilithium3-private\.key` allowlist entry is removed, since the code no longer produces that name. No `ml-dsa-65-private\.key` entry is added: real key files with that name were committed once (INC-8), so the name must stay flaggable.

## 7. Not inventoried

These are outside this change, and this document does not cover them:

- TLS and the certificates in front of the API.
- Encryption at rest in PostgreSQL or Supabase, and in any backups.
- Symmetric encryption, if any, of stored records. Nothing was checked here.
- Dependencies of the connectors repository (`parmana-connectors`) and the SDKs in `typescript/` and `python-connector-sdk/`.
- The random number source used for key generation (it comes from Node and OpenSSL).

## 8. Phase 1 additions (2026-12-11)

This section covers the uses in the plan's phase 1 list that sections 1 to 4 do not cover: signing outside the provider classes, token verification, Postgres TLS, HMAC, and random values.

Each entry was read from the code on 2026-12-11 (branch `claude/new-session-2pr3xt`). Owners come from `.github/CODEOWNERS`, which names `@pavancharak` as owner of every path. Entries marked "not traced" were not read in this pass.

### 8.1 Signing and verification outside the provider classes

Status after the 2026-12-11 permanent decisions: every signing site outside the provider classes now goes through a provider. The verify sites stay direct, for the reasons in the last column (item 4 in 8.9 is not approved, so they have not moved).

| Site                                                                                                           | Call                                                                                     | Key or input                                                                                         | Status                                                                                                                                                                                                                                                                         | Owner       |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| `packages/api/src/startServer.ts` (`inboundSignersFromKeys`, via `packages/api/src/inbound/inboundSigners.ts`) | `Ed25519SignatureProvider.sign`, `Dilithium3SignatureProvider.sign`                      | `PARMANA_KEY_MATERIAL_JSON`. Primary must be Ed25519, secondary ML-DSA-65. Other types stop startup. | **Moved to providers.** Byte-identical output for Ed25519 (tested).                                                                                                                                                                                                            | pavancharak |
| `packages/api/src/inbound/bypassProbeFromEnv.ts`                                                               | Provider chosen by key type (Ed25519 or ML-DSA-65)                                       | `BYPASS_PROBE_SIGNING_KEY_PEM`. Other types are a config error.                                      | **Moved to providers.**                                                                                                                                                                                                                                                        | pavancharak |
| `packages/execution-control/src/GatewayAttestation.ts`                                                         | `Ed25519SignatureProvider.sign` and `verify` (async)                                     | Gateway attestation key, Ed25519 only (`createGatewayKeyPair.ts` refuses other types)                | **Moved to providers** (2026-12-11, item 6). `ConnectorAuthenticator.authenticateGateway` and `authenticateGatewayForRequest` are now async. Callers await them.                                                                                                               | pavancharak |
| `packages/policy/src/v2/approvals.ts` (`signApproval` signs, `verifyApproval` verifies)                        | `signatureProviderFor(algorithm)` in `SignatureAlgorithmRule.ts` (signing and verifying) | Approver key, Ed25519 or ML-DSA-65, by the key's own type (8.8 G, revised 2026-12-19)                | **Signing and verifying use the provider.** Signing moved on 2026-12-11 (item 5). `approvals.ts` no longer imports raw `sign` or `verify`, so the raw-call guard no longer lists it. The verify() semantics decision (8.8 E, item 4) still applies to the other raw verifiers. | pavancharak |
| `packages/policy/src/v2/sourceAnswer.ts` (line 299)                                                            | `verify(null, …)`                                                                        | Key chosen by `entry.algorithm`, checked against the key type first                                  | Still direct. The package blocker is gone (item 5). The remaining blocker is the verify() semantics decision (8.8 E, item 4): the provider's `verify()` also accepts commitment signatures for large messages and requires canonical base64.                                   | pavancharak |
| `packages/crypto/src/KeyValidityStore.ts`                                                                      | `verify`                                                                                 | Signed `key-validity.json`                                                                           | Still direct. Same `verify()` difference as above.                                                                                                                                                                                                                             | pavancharak |

The provider classes (`Ed25519SignatureProvider.ts`, `Dilithium3SignatureProvider.ts`) are frozen (D8). Callers may use them without changing them.

### 8.2 Token verification

| Mechanism                                           | Where                                                                                          | Algorithm allowlist                                                                                                                                | Notes                                                                                                                                                                                                                                     | Owner       |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| GitHub OIDC JWT (`GitHubOidcAuthenticator`)         | `packages/api/src/auth/GitHubOidcAuthenticator.ts:99-231`                                      | `RS256` only. Any other `alg` is refused with "unsupported algorithm" (line 119-120). Keys must be RSA with `alg` `RS256` or unset (line 223-226). | Keys come from GitHub's JWKS, fetched with a 5-second timeout (lines 263-275). The JWKS URL is set by policy.                                                                                                                             | pavancharak |
| Credential routing (`CompositeCallerAuthenticator`) | `packages/api/src/auth/CompositeCallerAuthenticator.ts:22-33`                                  | Not applicable                                                                                                                                     | A credential shaped like a JWT goes to the OIDC authenticator. Any other credential goes to the static-key authenticator.                                                                                                                 | pavancharak |
| Static bearer keys (`StaticKeyAuthenticator`)       | `packages/api/src/auth/StaticKeyAuthenticator.ts:46-62`, `packages/api/src/auth/hashApiKey.ts` | Not applicable                                                                                                                                     | Stored as an unsalted SHA-256 digest, compared with `timingSafeEqual`. The keys come from `generateCallerKey`, which takes 32 bytes from `randomBytes` (`packages/crypto/src/KeyGeneration.ts:91`). At 256 bits, a fast hash is adequate. | pavancharak |

### 8.3 Postgres transport

| Mechanism          | Where                                                        | Behaviour                                                                                                                                                                  | Notes                                                                                                                                              | Owner       |
| ------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| CA-verified TLS    | `packages/storage/src/postgres/PostgresPoolFactory.ts:20-59` | With `PARMANA_DATABASE_CA_FILE` or `PARMANA_DATABASE_CA` set, the pool uses `rejectUnauthorized: true` against that CA, and `sslmode` in the URL is removed (lines 63-71). | Fails closed if the CA cannot be read.                                                                                                             | pavancharak |
| URL `sslmode` only | `packages/shared/src/config/Doctor.ts` (`checkDatabaseUrl`)  | Without a CA, the connection depends on `sslmode` in `DATABASE_URL`.                                                                                                       | `sslmode=require` encrypts but does not verify the server certificate. The Doctor now warns about this (8.8 B). `verify-full` without a CA passes. | pavancharak |

### 8.4 HMAC

| Use                               | Where                                                           | Key source                                                                                     | Notes                                                                                       | Owner       |
| --------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------- |
| Alert signing (outbound)          | `packages/runtime/src/alerts/AlertSink.ts:107`                  | `ALERT_WEBHOOK_SECRET` (`packages/api/src/bootstrap/createAlertSink.ts:18`)                    | HMAC-SHA-256. Signs only when the variable is set.                                          | pavancharak |
| Approval-needed notice (outbound) | `packages/api/src/bootstrap/createApprovalNeededNotifier.ts:32` | The secrets provider (`SecretsProviderBootstrap`), not read further                            | HMAC over `timestamp.body`.                                                                 | pavancharak |
| Policy events (inbound check)     | `packages/api/src/policyV2/policyV2EventsAuth.ts:12, 22`        | `PARMANA_POLICY_V2_EVENTS_SECRET`, at least 32 characters (`createPolicyV2Runtime.ts:125-132`) | Checks `sha256=` HMAC with `timingSafeEqual`. The endpoint is off unless the secret is set. | pavancharak |

### 8.5 Random values

| Use                                       | Where                                                                                                                                                                           | Security role                     | Notes                                                                                                                                         | Owner       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `randomUUID()` for record and check IDs   | Many sites in `packages/runtime/src` and `packages/api/src`                                                                                                                     | Identifiers                       | Not secret.                                                                                                                                   | pavancharak |
| `randomUUID()` for the gateway session ID | `packages/execution-gateway/src/connector-runtime/InMemoryGatewaySessionAuthority.ts:20`, and `packages/execution-control/src/GatewaySessionStore.ts:45` (the production store) | Internal handle, not a credential | Reviewed (8.8 C). A caller cannot present the ID to gain access. It is checked with connector, authorization, content, expiry and single use. | pavancharak |
| `randomBytes(16)` for a status nonce      | `packages/api/src/routes/kill-switch.ts:129`                                                                                                                                    | Replay nonce                      | Only used when the caller sends no nonce.                                                                                                     | pavancharak |
| `randomUUID()` for source request nonces  | `packages/api/src/policyV2/policyV2SourceClient.ts:75`, `packages/api/src/business-sources/HttpBusinessSignalSource.ts:188`                                                     | Nonce                             | Not traced for replay checks.                                                                                                                 | pavancharak |

Random values come from Node's CSPRNG, as section 7 says.

### 8.6 Hashes outside `packages/crypto/src`

SHA-256 is also used in `packages/policy/src/v2` (`review.ts`, `evidence.ts`, `register.ts`, `approvals.ts`, `decision.ts`), `packages/api/src/policyV2/policyV2Decisions.ts`, `packages/api/src/auth/governanceGuards.ts`, and `packages/api/src/routes/reference.ts`. The grep that found them was truncated, so the list is not complete. Owner: pavancharak.

### 8.7 Traced and not traced

Traced on 2026-12-11:

- HMAC secret sources (8.4). `ALERT_WEBHOOK_SECRET` (`createAlertSink.ts:18`), `PARMANA_POLICY_V2_EVENTS_SECRET` (`createPolicyV2Runtime.ts:125-132`), and for the approval-needed notice, the secret named by `APPROVAL_WEBHOOK_SECRET` (`createApprovalNeededNotifier.ts:12`), resolved through `SecretsProviderBootstrap.create().getSecret(...)`.
- API key generator. `generateCallerKey` takes 32 bytes from `randomBytes` (`packages/crypto/src/KeyGeneration.ts:91`).
- Approval signing and verification (8.1). The approver registry accepts `ed25519` and `ml-dsa-65` keys (`createApprovalIssuerRegistry.ts:76-78`). The legacy approval issuers accept only `ed25519` (`codeApprovalIssuers.ts:274`).
- Gateway key pair. `createGatewayKeyPair.ts` loads an existing keypair from `PARMANA_KEY_DIR` and generates nothing. It now refuses a key that is not Ed25519, and a test covers that.
- Source-answer nonces. Each query carries a `randomUUID` nonce that the answer must echo. The nonce is single-use, held in a `NonceStore`, and consumed last in the check order (`sourceAnswer.ts:193-216`).
- Searches for application-level encryption. The grep for `cipher` in `packages/` found no matches.

Not traced:

- The secrets provider behind `SecretsProviderBootstrap`. It is not read here, so how secrets are stored and rotated is not covered.
- Whether `PARMANA_KEY_MATERIAL_JSON` is the only way private keys reach the process in production. Only the sites in 8.1 were read.

### 8.8 Decisions

Owner: pavancharak, per `.github/CODEOWNERS`. These decisions were made at the owner's request. Items A to F were recorded on 2026-12-11 in `docs/assurance/updates/2026-12-11-crypto-inventory-decisions.md` and `...-permanent-fixes.md`. Items G and H, and the status of B, C, D and E, were recorded on 2026-12-11 in `docs/assurance/updates/2026-12-11-crypto-permanent-decisions.md`.

**A. Owners.** Every row is owned by pavancharak. CODEOWNERS says to name second reviewers on crypto, policy, auth and workflow paths when they join.

**B. Doctor and `sslmode` without a CA. Decided: warn outside production, fail in production.** `require` encrypts but does not check the server certificate, so a database with no CA can be impersonated. Outside production, `sslmode=require` with no CA warns, so existing non-production deployments keep running and the gap stays visible. In production (`NODE_ENV=production` with Postgres storage), no CA is a failure for any `sslmode`, including none. The Doctor checks this in `checkDatabaseUrl` (`packages/shared/src/config/Doctor.ts`). The Doctor is a manual script, so the same rule is also a boot gate: `assertDatabaseTlsConfigured` (`packages/api/src/bootstrap/assertDatabaseTlsConfigured.ts`), called from `assertStorageConfigured`, refuses to start production with Postgres and no `PARMANA_DATABASE_CA_FILE` or `PARMANA_DATABASE_CA`. The image now carries the RDS CA bundle at `/etc/parmana/rds-ca.pem` (`docker/rds/README.md`), and the App Runner runtime environment points at it (`infra/parmana-prod-api/main.tf`). Open point: the production `DATABASE_URL` uses `sslmode=require` (`infra/parmana-prod-database/main.tf:156`), so the CA is loaded but the URL still asks for `require` only. See 8.9 item 5.

**C. Gateway session ID as a credential. Decided: it is not one.** The ID is issued inside the process, passed to the connector, and written to the audit log. No API route returns it. `verifyAndConsume` and `consume` also require the connector, authorization, content hash, expiry and single use to match. The comment on `InMemoryGatewaySessionAuthority` said production used mTLS. That was wrong. Production uses `InMemoryGatewaySessionStore` in `@parmana/execution-control`. The comment is corrected. Both stores keep sessions in process memory, so they do not survive a restart or span several API instances. See H.

**D. Raw `sign()` and `verify()` outside the providers. Decided: move every signing site that can move, guard the rest, and record the blockers.** Done: the inbound decision signers, the bypass probe, the Gateway attestation, and `signApproval` are on the providers. Their output is unchanged for the supported key types. The guard is `tests/architecture/raw-signing-call-sites.test.ts`. It keeps the set of files that import `sign` or `verify` from `node:crypto` equal to an allowlist with a reason for each. A new site fails the build, and a removed one must come off the list. The allowlist now has six entries. `GatewayAttestation.ts` left it on 2026-12-11, and the remaining entries are the verify sites in E, the `KeyValidityStore`, the GitHub OIDC verifier, and the two provider classes.

**E. Provider `verify()` semantics. Open. Not approved on 2026-12-11.** The Ed25519 provider's `verify()` accepts a commitment signature for messages over 4096 bytes (`SignatureCommitment.ts`), and requires canonical base64. Raw `verify()` does neither. Moving `sourceAnswer.ts`, `KeyValidityStore.ts` or the approval verifier onto the provider would change which signatures are accepted. The owner did not approve the proposed change (canonical encoding enforced in callers). Nothing was implemented for this item. Either the provider's behaviour should be made explicit per caller, or the stricter raw behaviour should be kept.

**F. Key types at load time. Decided: refuse other key types.** Three loaders now refuse keys of the wrong type, instead of signing under the wrong label. The inbound signers refuse a primary that is not Ed25519, or a secondary that is not ML-DSA-65, and stop startup. The bypass probe refuses any key that is not Ed25519 or ML-DSA-65. The gateway key pair loader refuses any key that is not Ed25519. Tests cover each refusal.

**G. Approver key algorithm. Decided on 2026-12-11: Ed25519 only. Revised on 2026-12-19: Ed25519 or ML-DSA-65.** `packages/policy/src/v2/approvals.ts` exports `APPROVER_KEY_TYPE = "ed25519"` and `isApproverKey`. `signApproval` refuses any other key. `approvalChecker` refuses a registered key that is not Ed25519 with `WRONG_ALGORITHM`, before verifying. `ApproverKeys.register` refuses it through `readEd25519PublicKey`. The API registries (`createApprovalIssuerRegistry.ts`, `codeApprovalIssuers.ts`) refuse a stored key that is not Ed25519, using the same constant. The approval artifact v3 path is not covered by this decision: see 8.9 item 3. **Revised 2026-12-19:** `APPROVER_KEY_TYPE` is removed. The one rule in `packages/crypto/src/providers/signature/SignatureAlgorithmRule.ts` names the algorithms (Ed25519 and ML-DSA-65), `algorithmOfKey` reads the key's own type, and every approver and source path uses it. The 2026-12-11 text above stays as the record of that decision. The change to the frozen files it needed is recorded in `docs/assurance/FROZEN_CORE.md` (decision D37). The same day, version 2 approvals were moved onto the same rule: the server checks a version 2 signature with the provider for the algorithm it names, and the SDKs sign ML-DSA-65 keys.

**H. Production topology. Decided: pin production to one instance now. A durable session store is a separate design task.** `infra/parmana-prod-api/main.tf` sets the App Runner autoscaling maximum to `max_size = 1`, with a comment that says why. `infra/parmana-prod-api/README.md` says the same. Nothing in code enforces the limit. The limit is an infrastructure setting, so it applies only once the owner applies that Terraform. It must stay at one until the session stores are durable (8.9 item 1).

### 8.9 Open items for the owner

1. **Durable session store.** The production session stores are in memory (C). The instance cap (H) is the only control. Design a durable, shared store, then raise the cap. Not started.
2. **Done 2026-12-11.** Production with no CA fails the Doctor and refuses to start (B). Owner to apply the infrastructure change in the image build and in App Runner.
3. **Done 2026-12-11 for approvals, revised 2026-12-19.** The approval key was Ed25519 only (G); it is now Ed25519 or ML-DSA-65. Still open: the approval artifact v3 path. `packages/crypto/src/ApprovalArtifactCrypto.ts` (`providerForPrivateKey`) accepts ML-DSA-65 keys, and `packages/api/src/routes/sandbox-approvals.ts` uses it. Decide whether artifact v3 should use the same rule as approvals, which now accepts Ed25519 or ML-DSA-65 (G, revised 2026-12-19).
4. **Not approved.** The provider `verify()` semantics for `sourceAnswer.ts`, `KeyValidityStore.ts` and the approval verifier (E). Owner decision still needed. No code changed.
5. **Done 2026-12-11 for the package graph.** `@parmana/policy` depends on `@parmana/crypto` (item 5 of the decision). Still open: the production `DATABASE_URL` uses `sslmode=require` (B). Decide whether to change it to `verify-full` so the CA is used for certificate checks. This is a change to the production secret, so it is an owner action.
6. **Done 2026-12-11.** `GatewayAttestation.ts` signs and verifies through `Ed25519SignatureProvider`. The authenticator interface is async (item 6 of the decision). No change to the frozen provider files (D8).
7. Trace the secrets provider and key storage paths listed as not traced in 8.7.
8. **Discrepancy to resolve.** `infra/parmana-prod-api/main.tf:267` sets `KEY_PROVIDER = "local"` for App Runner, and the Secrets Manager signing alias `alias/parmana-prod` exists (`infra/parmana-prod-signing/`). Section 4 describes production signing in both modes. The owner must confirm which key provider production uses, so this section can state it exactly. Not changed here.
