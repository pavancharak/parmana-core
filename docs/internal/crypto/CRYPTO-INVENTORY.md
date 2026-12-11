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

| Site                                                   | Call                                                                 | Key or input                                | Notes                                                                                                                                    | Owner       |
| ------------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `packages/api/src/startServer.ts:172-174`              | `sign(null, bytes, key)` with the primary and secondary private keys | `PARMANA_KEY_MATERIAL_JSON`                 | Inbound decision signing. Bypasses `SignatureProvider`. The algorithm comes from the key type, not from configuration.                   | pavancharak |
| `packages/api/src/inbound/bypassProbeFromEnv.ts:107`   | `sign(null, bytes, key)`                                             | Key read from the environment               | Signs the inbound bypass probe.                                                                                                          | pavancharak |
| `packages/policy/src/v2/sourceAnswer.ts:299`           | `verify(null, bytes, key, sig)`                                      | Key chosen by `entry.algorithm`             | Checks business-source answers. Refuses when the algorithm does not match the key type first (line 281-291).                             | pavancharak |
| `packages/policy/src/v2/approvals.ts:174` and `:257`   | `sign(null, …)` and `verify(null, …)`                                | Approver key from `deps.approvers.keyFor()` | Signs and checks approval payloads. The file has no algorithm allowlist of its own. Safety depends on the approver registry (see 8.8 E). | pavancharak |
| `packages/execution-control/src/GatewayAttestation.ts` | `sign` and `verify`                                                  | Gateway attestation key                     | Mints and checks Gateway attestations with Ed25519, which the code fixes. Found by the new guard in 8.8 D.                               | pavancharak |
| `packages/crypto/src/KeyValidityStore.ts`              | `verify`                                                             | Signed `key-validity.json`                  | Inside the crypto package, but not behind a provider.                                                                                    | pavancharak |

The provider classes (`Ed25519SignatureProvider.ts`, `Dilithium3SignatureProvider.ts`) are the only places that should call these directly. Section 8.8 D records the decision and the guard.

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

### 8.7 Traced in this pass, and not traced

Traced on 2026-12-11:

- HMAC secret sources: the three sources are listed in 8.4.
- API key generator: `generateCallerKey` uses `randomBytes(32)` (8.2).
- Approval signing and verification: call sites are in 8.1. The approver registry accepts `ed25519` and `ml-dsa-65` keys (`packages/api/src/bootstrap/createApprovalIssuerRegistry.ts:76-78`). The legacy approval issuers accept only `ed25519` (`packages/api/src/bootstrap/codeApprovalIssuers.ts:274`).
- Searches for application-level encryption: the grep for `cipher` in `packages/` found no matches.

Not traced:

- `packages/api/src/bootstrap/createGatewayKeyPair.ts`: it loads an existing keypair from `PARMANA_KEY_DIR` and generates nothing. Its key type was not checked.
- The secrets provider behind `createApprovalNeededNotifier.ts`.
- The replay checks for the source nonces in `policyV2SourceClient.ts` and `HttpBusinessSignalSource.ts`.

### 8.8 Decisions (2026-12-11)

Owner: pavancharak, per `.github/CODEOWNERS`. These decisions were made at the owner's request in this session. Review them in the pull request.

**A. Owners.** Every row above is owned by pavancharak. CODEOWNERS says to name second reviewers on crypto, policy, auth and workflow paths when they join.

**B. Doctor warning on `sslmode=require` without a CA. Decided: warn, do not fail.** `require` encrypts the connection but does not check the server certificate, so a production database with no CA can be impersonated. A fail would stop existing deployments from starting. A warning keeps them running and makes the gap visible. Implemented in `packages/shared/src/config/Doctor.ts` (`checkDatabaseUrl`). The check passes when a CA is set, and passes `verify-full` without one. Tests added in `packages/shared/tests/unit/doctor.test.ts`; 66 tests pass.

**C. Gateway session ID as a credential. Decided: it is not one.** The ID is issued inside the process, passed to the connector, and written to the audit log. No API route returns it. `verifyAndConsume` (`InMemoryGatewaySessionAuthority.ts`) and `consume` (`GatewaySessionStore.ts`) also require the connector, authorization, content hash, expiry and single use to match. The comment on `InMemoryGatewaySessionAuthority` said production used mTLS. That was wrong: production uses `InMemoryGatewaySessionStore` in `@parmana/execution-control`. The comment is corrected. Open: both stores keep sessions in process memory, so they do not survive a restart or span several API instances. The owner must confirm the production topology (see open item 1).

**D. Raw `sign()` and `verify()` outside the provider classes. Decided: do not move them now. Guard them instead.** Moving them is the right end state, but two things block it in this change. First, the provider files are in the frozen-core manifest (`docs/assurance/frozen-core.manifest.json`), and changes there need owner review under D8. Second, the sites are spread across policy, api and execution-control. The guard is `tests/architecture/raw-signing-call-sites.test.ts`. It finds every file under `packages/*/src` that imports `sign` or `verify` from `node:crypto`, and it fails unless the set matches an allowlist of nine files with a reason each. A new site fails the build. A removed site also fails, so the list cannot go stale. The guard was checked against a probe file: it failed as expected, and the probe was removed. The plan is for each allowlisted site to move behind a provider when it is next changed, with the allowlist shrinking as it does.

**E. Approval key algorithm.** Open. The approver registry accepts ML-DSA-65 keys, but the legacy approval issuers accept only Ed25519. `approvals.ts` checks no algorithm itself, so the allowed set depends on which registry is in use. Needs a decision before ML-DSA-65 approver keys are offered (see open item 3).

### 8.9 Open items for the owner

1. Confirm the production topology. If the API runs as more than one instance, the in-memory session stores need replacing before go-live (8.8 C).
2. Confirm that the Doctor warning (8.8 B) is the intended behaviour, and whether production (`CRYPTO_MODE=single`, KMS, no CA) should be failed rather than warned.
3. Decide the approver key algorithm (8.8 E).
4. Trace the remaining "not traced" items in 8.7.
