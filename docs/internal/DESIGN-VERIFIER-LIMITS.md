# Design note: closing the three limits of the partner-side verifier

Status: proposal. No code has changed. Owner decisions are listed at the end.
Gaps: G-173 (key distribution). Related: G-166 (checker key status), G-167 (key to person), G-174 (shared format).

## 1. The problem

A partner verifies a Parmana authorisation with `@parmana/envelope-verifier`, the standalone verifier (`@parmana/verifier`, `parmana-verifier`), or `python/parmana/crypto/offline_verifier.py`. Those checks are the signature, the expiry, the time-to-live bound, and the nonce, in that order. A pass proves that Parmana's signing key signed this envelope. Three things a pass does not prove:

1. **Whose key it is.** The verifier trusts whichever public key it is given. Today that key arrives out of band, for example by email (G-173).
2. **Single use across systems.** The nonce store is local to the receiving system. Two partners can each accept the same envelope once (envelope-verifier README).
3. **Approval validity.** The envelope does not reference the approval that stands behind the decision. The step-up check runs only inside Parmana's API (`PolicyChangeStepUpVerifier`), so a partner cannot check it.

## 2. Current facts (from the code)

- The envelope is `version: 1` (`packages/shared/src/domain/execution-authorization.ts`). It carries `authorizationId`, `nonce`, `decisionId`, `businessTransactionHash`, `policyName`, `policyVersion`, `authorizedAt`, `expiresAt`, and optional `policyContentHash`, `signalsHash`, `grantedCapability`, `authorityGrant`. The payload is signed; `keyId` is included as a label.
- The verifier's nonce store is an interface (`packages/envelope-verifier/src/NonceStore.ts`). The in-memory store loses state on restart, and the README requires a persistent store in production.
- The gateway records each consumed nonce against the authorisation's outcome (`ExecutionGateway.ts`, around the nonce check at line 673). That record lives inside Parmana, not with partners.
- The approval records already carry a signed `previousRecordHash` and `approverKeyId` (claim 2.60), so an approval can be named by hash.

## 3. Option sets

### 3.1 Key distribution (addresses limit 1)

| Option                                      | How it works                                                                                                                                       | Pros                                  | Cons                                                                              |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------- |
| A. Publish with a fingerprint in two places | Parmana publishes the current public key and its SHA-256 fingerprint on the docs site and in each signed release note. A partner compares the two. | Cheap, no new service, works now.     | Relies on the release note being trusted; rotation is manual.                     |
| B. Signed key list                          | A key file signed by an offline root key, listing each active key, its `keyId`, validity dates, and revocations. Partners pin the root key.        | Rotation and revocation are explicit. | A root key must be kept offline and managed.                                      |
| C. Key registry endpoint                    | Partners fetch keys from an HTTPS endpoint.                                                                                                        | Simple to integrate.                  | Trust moves to the endpoint and its TLS; a compromised endpoint substitutes keys. |

**Recommendation:** A now, with B as the next step. Add key rotation rules: a new key is published at least one release before it signs, and an old key stays valid for verifying old envelopes until its last `expiresAt`. C is not recommended as the only mechanism, because it makes the endpoint a trust root.

Links: G-166 (status of checker keys) and G-175 (identifiers) apply the same pattern to the checker side.

### 3.2 Single use across systems (addresses limit 2)

| Option                                    | How it works                                                                                                                                               | Pros                                                    | Cons                                                                            |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------- |
| A. Local only (current)                   | Each partner refuses a nonce it has already accepted.                                                                                                      | No dependency on anyone else.                           | Two partners can each accept the same envelope once.                            |
| B. Confirm with the gateway before acting | The partner calls the gateway, which records the nonce as consumed and answers "first use" or "already used". The gateway already records consumed nonces. | One place decides; no shared database between partners. | The partner's action depends on the gateway being reachable; adds a round trip. |
| C. Shared nonce store                     | Partners share a persistent store (for example a database or a consensus service).                                                                         | No round trip to Parmana.                               | Shared infrastructure among competing organisations; hard to agree on.          |

**Recommendation:** B for high-value actions such as refunds and payments, where a double action costs money. A for low-value or read-only actions, where the local check is enough and the README already says so. C is not recommended unless partners form a consortium that wants to run it.

### 3.3 Approval reference in the envelope (addresses limit 3)

Add an optional field `approvalRecordHash`: the SHA-256 of the approval record that authorised the policy version behind the decision. It is signed with the rest of the payload.

- **Format.** This requires a new envelope `version: 2`. Version 1 verifiers stay unchanged; version 2 verifiers accept the field and ignore it if they cannot check it.
- **Who checks it.** A verifier that holds the approval record (or can fetch it from Parmana) recomputes the hash and compares it. Partners that do not hold it simply see the hash and cannot check the approval, which is no worse than today.
- **Cross-repo work.** The change touches the TypeScript envelope verifier, the Python offline verifier, and the standalone verifier in its own repository, plus the signing path in the API. Each must accept version 2 before the API starts emitting it.
- **Recommendation.** Add the field in version 2, with the rollout order: verifiers first, then the API.

## 4. Rollout order

1. Publish the key fingerprint and rotation rules (3.1, option A). Documentation only.
2. Decide the single-use option for each action class (3.2). Document it in the partner guide.
3. Ship verifier support for envelope version 2 in all three verifiers.
4. Enable version 2 emission in the API, starting with one partner.
5. Move to a signed key list (3.1, option B) once the root key process is agreed.

## 5. What this does not fix

- A verifier still cannot check the checker's identity (G-167). It can check that the approval record exists and matches.
- A compromised signing key is still trusted until it is revoked (G-170, G-166).
- The nonce option B depends on the gateway's availability and on its own storage, which are covered by G-164 and G-170.

## 6. Tests that would show each fix works

- **Key:** a verifier refuses an envelope signed by a key not in the signed key list, and accepts one in it after rotation.
- **Single use:** the second use of an envelope is refused by the gateway-confirmation path, while the local-only path accepts it once per system (documented, expected).
- **Approval reference:** a version 2 envelope with a wrong `approvalRecordHash` fails when the approval record is available; a version 1 envelope still passes unchanged.

## 7. Decisions needed from the owner

1. Key distribution: confirm option A now and B next, and name the root-key holder for B.
2. Single use: confirm B for payment and refund actions, and A elsewhere.
3. Approval reference: confirm version 2 and the rollout order, and name the first partner.
