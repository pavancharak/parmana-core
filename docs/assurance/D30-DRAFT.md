# Decision: Signature algorithm migration for verification (DRAFT)

- **Reference:** D30 (proposed; not yet numbered in `ASSURANCE_DECISIONS.md`)
- **Source:** cryptographic agility audit (`docs/site/cryptography/overview.mdx`, "No signature algorithm migration path yet"), and the D28 record of 2026-12-03
- **Date recorded:** 2026-12-03 (draft; not decided)
- **Owner:** Pavan Charak
- **Status:** Superseded by the D30 entry in `docs/ASSURANCE_DECISIONS.md` (2026-12-03). The text below is the draft as written before the decision. Its status notes are historical. Phase 1 (key validity windows on the server) and phase 1b (verifying records under a retired algorithm, with the downgrade guard) are implemented on branch `claude/crypto-agility-proposal`, not merged and not reviewed. Phase 1b tests: `packages/crypto/tests/unit/key-validity-algorithm-migration.test.ts`. Phase 2 (key validity in the frozen `OfflineVerifier.ts`, optional `keyValidity` input) is implemented on the same branch, with tests in `packages/crypto/tests/unit/offline-key-validity.test.ts`. `OfflineVerifier.ts` is frozen, so `tests/assurance/frozen-core.test.ts` now fails on this branch by design. The manifest is **not** regenerated. It needs CODEOWNERS review first (`FROZEN_CORE.md`, step 4). `VerificationCrypto.ts`, `KeyValidityStore.ts` and `CryptoBootstrap.ts` are not frozen.

### Phase 1b as implemented

- Each signature entry is verified under its own algorithm (`CryptoBootstrap.signatureProviderFor`), so an ML-DSA-65 entry is checked after the server has moved to Ed25519.
- Downgrade guard: every key listed in `key-validity.json` whose window covers the record's `createdAt` (and is not compromised) must have signed the record. Removing an entry that was required at creation refuses the record.
- A record carries at most one entry per algorithm, and zero entries are refused.
- `validUntil` stays exclusive. Compromised keys are refused for every record, whatever the date.
- Open for the owner: whether the same behaviour should be mirrored in the frozen `OfflineVerifier.ts` (phase 2).

## Question

A deployment can sign with one primary algorithm at a time. If it changes from Ed25519 to ML-DSA-65 (or a later algorithm), can records signed under the old algorithm still be verified, and on what terms?

Today the answer is partly yes and partly no:

- **Offline verifiers:** yes. `verifyExecutionTrustRecordOffline` and both `parmana-verifier` implementations check every entry in `signatures` against the algorithm that entry names, and accept one or two entries (D24, ADR-0016).
- **Server verification:** no. `VerificationCrypto` in single mode accepts one entry for the configured primary, and in hybrid mode requires the configured pair. A record whose entries name an algorithm the process no longer configures is not verified by the server.
- **Trust policy:** no time bound. The only cutover is `hybridRequiredFrom`, which decides when two entries are required. Nothing says when an algorithm stops being accepted.

## Options considered

1. **Keep the current behaviour and document it.** Records stay verifiable only while their algorithm is configured on the server. Smallest change. Records made under a retired algorithm become unverifiable by the server. Offline verifiers still verify them, but only if their trust file trusts the old key.
2. **Algorithm allowlist with validity windows in the trust policy (recommended).** The trust file lists each accepted algorithm and key, with optional `acceptedFrom` and `retiredFrom` dates. Verification dispatches on each entry's `algorithm`, not on the configured primary. A record is accepted when every entry it needs is accepted at the record's `createdAt`. Retiring an algorithm is a dated change to the trust file, reviewed like any other trust change. The same mechanism covers the Ed25519-to-ML-DSA move without a new record format.
3. **Re-sign historical records on each migration.** Keeps one algorithm per stored record, but rewrites history and breaks the record's own hash and signature commitments. Rejected: it defeats the purpose of a trust record.

## Recommendation

Option 2. It uses the pattern that already exists (`hybridRequiredFrom`, the per-entry dispatch in the offline verifiers, and the D28 rule that the format names what it uses). It does not change the record format, so no record is re-signed and no stored evidence changes.

The change must follow `docs/assurance/FROZEN_CORE.md` in full. `VerificationCrypto.ts`, `OfflineVerifier.ts` and `ExecutionTrustRecordCanonicalView.ts` are frozen, so owner review, CODEOWNERS approval, and a regenerated manifest are required. The Node and Python verifiers must change together, with shared vectors for each window (valid before `retiredFrom`, refused after).

Two points need the owner's decision before implementation:

- Whether a retired algorithm is refused for records created after `retiredFrom` only, or for all records. The recommendation is records created at or after `retiredFrom`, so the history stays verifiable.
- Whether the trust file should be signed. Today it is a file the operator controls. A dated retirement is only as trustworthy as the file that carries it.

## Owner decision

Partly recorded, 2026-12-03. In the session the owner asked for "the best long term permanent fix" for this gap. Taken as the recommended option:

- **Option 2 (allowlist with validity windows)** implemented: server (phase 1, 1b) and offline verifier (phase 2).
- **Refusal scope:** records created at or after a key's `validUntil` are refused; earlier records stay verifiable. The downgrade guard requires every key valid at creation to have signed.
- **Trust file signed:** `key-validity.json` is trusted only with a detached Ed25519 signature in `key-validity.json.sig`, made over the exact file bytes by the key pinned in `PARMANA_KEY_VALIDITY_PUBLIC_KEY_FILE`. The pinned key lives outside the key directory. A present file with no pinned key, no signature, or a signature that does not verify stops the process at startup. Taken as the recommended option in the owner's "best long term permanent fix" direction, 2026-12-03.

The frozen manifest regeneration for phase 2 is part of the owner's review, not part of this record.

## Effect on the documents

| Document                                     | Change (on implementation, not on this draft)                                     |
| -------------------------------------------- | --------------------------------------------------------------------------------- |
| `docs/ASSURANCE_DECISIONS.md`                | Record D30 with the owner's decision.                                             |
| `docs/assurance/OPEN_ITEMS.md`               | Add the D30 decision item, then close it on implementation.                       |
| `docs/assurance/frozen-core.manifest.json`   | Regenerated in the same diff as the source change, after review.                  |
| `docs/site/cryptography/overview.mdx`        | Replace the "No signature algorithm migration path yet" section.                  |
| `docs/OPERATING-MODES.md` (parmana-verifier) | Describe the allowlist and its dates.                                             |
| `CHANGELOG.md` (parmana-verifier)            | Breaking change if the allowlist replaces the current configured-algorithm check. |

## Not changed by this decision

- The score policy, the phase exit criteria and the acceptance principles in `docs/ASSURANCE_TESTING_PLAN.md`.
- The frozen-core rule and procedure in `docs/assurance/FROZEN_CORE.md`.
- Schema version 3 and the whole-record signature (D24, D28).
- Ed25519 as the default signer. ML-DSA-65 remains opt-in until the owner decides otherwise.
