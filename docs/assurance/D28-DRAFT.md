> **Superseded:** this draft is recorded as D28 in `docs/ASSURANCE_DECISIONS.md`, which is the authoritative copy.

# Decision: Schema v3 completion and hash algorithm identifier (DRAFT)

- **Reference:** D28 (amends D24)
- **Source:** D24 (owner decision of 2026-11-21); cryptographic agility audit of parmana-core at `83cf63f` (2026-12-03)
- **Date recorded:** 2026-12-03 (draft; not yet decided)
- **Owner:** Pavan Charak
- **Status:** Proposed, awaiting owner decision. This draft records no decision.

## Question

D24 decided that every trust record is schema version 3, and that the legacy `signature` field is dropped. The code has only partly followed that. Should the v3 format also name the hash algorithm used for record hashing, and should the v2 path be removed in the same change as the frozen-core review?

Specifically:

1. Remove the schema v2 canonical path and the `2 | 3` type for `hybridSchemaVersion`.
2. Add a `hashAlgorithm` field to the v3 record, covered by the signatures.
3. Make the verifier read `hashAlgorithm` rather than hard-coding SHA-256.

## Current state (from the audit)

| Item                                       | State                           | Location                                                                                                                 |
| ------------------------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| v3-only acceptance in offline verification | Done                            | `packages/crypto/src/OfflineVerifier.ts`, `packages/crypto/src/VerificationCrypto.ts`, `parmana-verifier/src/verify.mjs` |
| v2 canonical path still present            | Not done                        | `packages/crypto/src/ExecutionTrustRecordCanonicalView.ts`                                                               |
| `hybridSchemaVersion` typed `2 \| 3`       | Not done                        | `packages/shared/src/config/Config.ts`                                                                                   |
| Legacy `signature` field in records        | Unconfirmed                     | Not checked in full. The v3 canonical view excludes it from coverage.                                                    |
| Record hash algorithm                      | Fixed to SHA-256, no identifier | `packages/crypto/src/providers/hash/SHA256HashProvider.ts`, `parmana-verifier/src/verify.mjs`                            |

## Options considered

1. **Finish D24 only.** Remove v2, drop the legacy `signature` field, keep SHA-256 implicit. Smallest change. A future hash change would need another format version.
2. **Finish D24 and add `hashAlgorithm` to v3 (recommended).** Same change, plus one signed field naming the hash. Because v3 signs every top-level field except `signatures`, `schemaVersion`, `verifications` and `receipts`, the new field is covered by the signatures. This is the only point at which the format can be changed cheaply.
3. **Options 2 and also extend the signature envelope to approvals, step-up authorizations and source answers.** Largest change. These records sit outside the frozen list and carry a different risk (forged authorization). Recommended as a separate decision, D29, so that each change can be reviewed on its own.

## Recommendation

Option 2. Finishing D24 and recording the hash algorithm are one format change and should be frozen together. Doing it once, now, avoids a later format migration for every stored record. Option 3 is a separate decision, because it changes approval and source-answer code outside the frozen core.

The change must follow `docs/assurance/FROZEN_CORE.md` in full: owner review, CODEOWNERS approval, manifest regenerated in the same diff, new test vectors, and the Python and TypeScript verifiers changed together.

## Owner decision

_Pending. To be recorded in the owner's words once decided._

## Effect on the documents

| Document                                                                  | Change (on implementation, not on this draft)                                                                 |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_DECISIONS.md`                                             | D24 status updated to "partly landed, completed by D28". D28 recorded as decided.                             |
| `docs/assurance/OPEN_ITEMS.md`                                            | Remove the D24 open item when D28 is implemented. Add D29 if option 3 is chosen.                              |
| `docs/assurance/frozen-core.manifest.json`                                | Regenerated in the same diff as the source change, after review.                                              |
| `docs/assurance/FROZEN_CORE.md`                                           | None expected.                                                                                                |
| `docs/site/cryptography/overview.mdx`                                     | Replace the "No algorithm migration path yet" section, which is partly out of date for the offline verifiers. |
| `packages/shared/src/config/Config.ts`                                    | `hybridSchemaVersion` typed as `3` only.                                                                      |
| `parmana-verifier` (`src/verify.mjs`, `OPERATING-MODES.md`, test vectors) | Read `hashAlgorithm`. Remove any v2 handling. Add vectors.                                                    |

## Not changed by this decision

- The score policy, the phase exit criteria and the acceptance principles in `docs/ASSURANCE_TESTING_PLAN.md`.
- The frozen-core rule and procedure in `docs/assurance/FROZEN_CORE.md`.
- The owner decision recorded in D24 (every trust record is v3), which this decision completes rather than replaces.
- Single-mode default signing (Ed25519). ML-DSA-65 remains opt-in.
