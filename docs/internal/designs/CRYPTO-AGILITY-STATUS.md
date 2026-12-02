# Crypto agility: status and gaps

Status: **recorded, 2 December 2026.** This note lists what cryptographic agility covers in the code today, what it does not cover, and the decision or input each gap needs. It is a status record, not a design. Designs for the gaps are in `VERIFIER-POLICY.md` and `POST-QUANTUM-MODE.md`.

Related: `DECISION-CRYPTO-MODE-DEFAULT.md` (CRYPTO-D1); `ADR-0016-Whole-Record-Signature-Schema-V3.md`.

---

## 1. What crypto agility means here

- Each signature names its algorithm, so a verifier knows how to check it.
- Verifiers reject algorithm names they do not know.
- Old and new signatures can coexist, so a deployment can move from Ed25519 alone, to hybrid, to ML-DSA-65 alone.
- Old public keys are kept, so past records can still be checked.

## 2. Implemented, and on `main`

| Capability                                                             | Where                                                                                        | Tested by                                                                                    |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Signatures name their algorithm; unknown names are rejected            | `packages/crypto/src/OfflineVerifier.ts`, `packages/crypto/src/HybridSignatureProvider.ts`   | `packages/crypto/tests/unit/schema-downgrade-negative.test.ts`                               |
| Records are schema version 3 only; version 2 is refused                | `packages/runtime/src/BusinessTrustRecordBuilder.ts`, `packages/shared/src/config/Config.ts` | `schema-downgrade-negative.test.ts`, `packages/shared/tests/unit/config.test.ts`             |
| A stripped or empty signature list is rejected                         | `packages/crypto/src/VerificationCrypto.ts`                                                  | `schema-downgrade-negative.test.ts`                                                          |
| Hybrid mode (Ed25519 plus ML-DSA-65) is supported and must verify both | `packages/crypto/src/HybridSignatureProvider.ts`                                             | `packages/crypto/tests/unit/whole-record-offline-verifier.test.ts` (skipped without Node 24) |
| Classical-only signing in production produces a warning                | `packages/shared/src/config/Doctor.ts`                                                       | `packages/shared/tests/unit/doctor.test.ts`                                                  |

## 3. Not implemented

| #   | Gap                                                    | Why it matters                                                                                                       | Who decides or provides                                        | What is needed                                                                                               |
| --- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 1   | The default `CRYPTO_MODE` is `single` (classical-only) | Most deployments sign with Ed25519 alone. A future break of Ed25519 would forge records that verify.                 | Owner (CRYPTO-D1)                                              | A decision on the default, and an exception register entry for each production deployment still on `single`. |
| 2   | The verifier policy file does not exist                | Verifiers still take the required algorithms from the record in some paths, so a record can weaken its own rule.     | Owner (approve the design in `VERIFIER-POLICY.md`)             | Approval, then implementation in both the TypeScript and Python verifiers.                                   |
| 3   | Records carry no trusted timestamp                     | A record can be backdated, and a backdated record cannot be told apart from an old one.                              | Owner (choice of timestamp authority)                          | A timestamp authority (RFC 3161) and its certificate, pinned in the policy.                                  |
| 4   | The KMS hybrid path is not verified against a real key | `CRYPTO_MODE=hybrid` with KMS is refused until it is.                                                                | Owner, with AWS credentials                                    | A round trip against a real KMS key, with the output saved as a dated record.                                |
| 5   | The repo's KMS signer does not support ML-DSA-65       | The end-state algorithm cannot yet be signed in KMS. Records over 4 KB also need the external message type.          | Engineering, after a short check of the region's KMS key types | Signer support for ML-DSA-65 and the external message type, tested.                                          |
| 6   | Policy key custody is not decided                      | The policy key signs the verifier policy. Losing it blocks verification; a leaked key lets someone change the rules. | Owner                                                          | A dedicated offline key on a hardware token, held by the owner, with a named second custodian.               |

## 4. Order

1. Decide the default and the exception register (gap 1).
2. Decide custody (gap 6) and the timestamp authority (gap 3). Both shape the policy file.
3. Approve the policy file design, then implement it (gap 2).
4. Run the KMS round trip (gap 4), then add ML-DSA-65 signer support (gap 5).
5. Switch the default only after gaps 2 to 5 are closed (gap 1).

## 5. Not changed by this note

- The default stays `single`.
- The published conformance vectors are not changed.
- No code is changed here.
