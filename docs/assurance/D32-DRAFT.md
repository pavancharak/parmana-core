# Decision: Long-term cryptographic agility for trust records (DRAFT)

- **Reference:** D32 (proposed; not yet numbered in `ASSURANCE_DECISIONS.md`)
- **Source:** cryptographic agility review of parmana-core (this draft), building on D24, D28 and D30; Google public policy page on post-quantum cryptography and the CISA and NSA joint statement of 2 December 2026, both read for context only
- **Date recorded:** 2026-12-05 (draft; not decided)
- **Owner:** Pavan Charak
- **Status:** Rules 4 and 5 adopted by the owner (see the owner decision below). Rules 1 to 3 and 6 to 10 are open. This draft changes no existing decision.

## Question

D30 gave trust records a key validity window and a signed trust file, so a retired algorithm can be dated out. What rules should govern signature algorithms, hash algorithms and historical evidence over the long term, so that changing cryptography does not change what a record means or invalidate it?

## Findings the question rests on

Checked against the code at the time of this draft:

- Signature algorithms are configurable through `PRIMARY_SIGNATURE_PROVIDER` and `SECONDARY_SIGNATURE_PROVIDER`. Only `ed25519` and `ml-dsa-65` are enabled at runtime (`IMPLEMENTED_SIGNATURE_ALGORITHMS` in `packages/shared/src/config/ConfigValidation.ts`).
- Rule 6 status: PR #901 removed `ecdsa-p256`, `ml-dsa-87` and `slh-dsa-sha2-128s` from `SignatureAlgorithms`, and `sha3-512` and `blake3` from `HashAlgorithms`. Both enums now list only what the build can run. A test checks that every remaining enum value is accepted. The test does not yet check for test vectors.
- `HashAlgorithms` now lists only `sha256`, the only implemented hash. D28's `hashAlgorithm` field is present in the record, and the verifier rejects a record whose stored hash differs from the configured one.
- Hybrid verification requires every signature entry to pass, and D30 phase 1b verifies each entry under its own algorithm.
- `KEY_PROVIDER=aws-kms` refuses ML-DSA (`assertSigningKeyMaterialConfigured.ts`), so post-quantum signing is local-key only.
- The crypto overview page still has a section headed "No algorithm migration path yet" (`docs/site/cryptography/overview.mdx`). This draft does not confirm whether that section is current.

## Options considered

1. **Keep the current state and document it.** Algorithms stay configurable, with no formal profile or retirement rules. Simplest, but leaves the enum/implementation mismatch and the KMS gap open, and gives no rule for how long classical keys stay trusted.
2. **Adopt a set of standing rules (recommended).** The ten rules below become standing policy. Each algorithm's introduction, hybrid period and retirement date is a dated owner decision in `ASSURANCE_DECISIONS.md`.
3. **Re-sign historical records at each migration.** Rejected. It rewrites history and breaks the record's own commitments, as D30 already decided.

## Recommendation

Adopt option 2, with these standing rules:

1. **Record the algorithm in every signed record.** Each signature names its algorithm and key ID. Verification uses the recorded value, never the current configuration. Unknown or unlisted algorithms are refused, not skipped.
2. **Make the record hash algorithm explicit and signed.** Land D28's `hashAlgorithm` field in the v3 record, covered by the signatures, and have the verifier read it rather than assume SHA-256.
3. **Keep the content hash independent of signatures.** The canonical record hash does not depend on any signature algorithm. Signatures sit on top as a list, so changing signature algorithms never changes what a record says.
4. **Sign every record hybrid from the first record.** Require a classical and a post-quantum signature on every record, starting with the first one. No record is ever created with a classical signature alone. A classical key is retired only later, through its validity window in the signed trust file, not by a code change. The owner has stated that no trust records exist yet, so this rule can take effect before any classical-only evidence exists. A KMS-backed deployment cannot meet this rule until rule 7 is closed, so such a deployment must not be enabled until then.
5. **Never re-sign history.** Keep retired public keys, with their validity windows, in the trust archive so old records stay verifiable without the old configuration. Anchor each record hash with a trusted timestamp when it is created, so a later algorithm break cannot be used to backdate a record.
6. **Make the enums match what runs.** Implement each declared algorithm with test vectors, or remove it from the enum. A CI check fails if a declared algorithm has no implementation or no test vector.

   _Status:_ the removal option is done (PR #901), and CI fails if an enum value is not accepted by the config parser. Remaining gap: no test-vector check. Re-adding a removed algorithm requires an implementation and test vectors first.

7. **Close the KMS gap before any KMS deployment depends on ML-DSA.** Decided by D34 (6 December 2026): the Ed25519 primary stays in KMS, and the ML-DSA-65 secondary is held in Secrets Manager, not KMS. Post-quantum signing is therefore local-key only, and this must be stated wherever KMS is documented. The server keeps refusing hybrid under `KEY_PROVIDER=aws-kms` until a real-KMS run is recorded (KM-1). Revisit this rule if KMS supports ML-DSA.
8. **Test migration end to end.** Keep fixture records signed under each algorithm, and verify them after every configuration change and key rotation. Cover tampered algorithm, unknown key and expired key cases. A record that stops verifying fails the build.
9. **Use versioned crypto profiles.** Bundle algorithms, key sizes and hash choices into a named profile with its own retirement date. Customers move between known profiles, not individual toggles.
10. **Govern retirement by decision.** Each algorithm's introduction, hybrid period and retirement date is a dated entry in `docs/ASSURANCE_DECISIONS.md`.

**Limit to state in customer material:** a record is only as strong as its weakest signature. Records signed hybrid from creation stay protected by the post-quantum signature after the classical key is retired. Any record signed classically alone, if one is ever created, would need a post-quantum signature or a timestamped anchor added before the classical key is retired. Under rule 4, none is created.

## Owner decision

Rules 4 and 5 are adopted, recorded as D32 in `docs/ASSURANCE_DECISIONS.md` (accepted as the recommendation, confirmed by the owner on 2026-12-05). Rule 5's timestamp anchoring needs a trusted timestamp source the project does not yet have, so it is not built. Rules 1 to 3 and 6 to 10 are not decided.

## Effect on the documents

If adopted, these documents would change. None of them is changed by this draft.

| Document                                                 | Change                                                                                                                                    |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_DECISIONS.md`                            | New decision entry D32, with the owner's answers to each rule.                                                                            |
| `docs/site/cryptography/overview.mdx`                    | Replace "No algorithm migration path yet" with the adopted rules and the customer limit.                                                  |
| `packages/shared/src/config/CryptoAlgorithms.ts`         | Trim the enums to implemented algorithms, or add the missing implementations (rule 6).                                                    |
| `packages/shared/src/config/ConfigValidation.ts`         | Keep `IMPLEMENTED_*` lists in step with the enums (rule 6).                                                                               |
| `docs/assurance/D28-DRAFT.md`                            | Note that D28's `hashAlgorithm` field is a prerequisite (rule 2).                                                                         |
| Signing path in `packages/crypto` and `packages/runtime` | Sign every new record with both a classical and a post-quantum key (rule 4). Verification already requires every signature entry to pass. |

## Not changed by this decision

- The score policy, the phase exit criteria and the acceptance principles in `docs/ASSURANCE_TESTING_PLAN.md`.
- D24, D28, D30 and D31 as decided.
- The frozen core and its manifest.
- Any existing trust record, signature or archived key.

## Status note (2026-12-06)

This note is added to the draft. The owner decision above is unchanged.

- **Rule 4 is not yet met in production.** `docs/assurance/OPEN_ITEMS.md` (PROD-1) records that production signs through KMS in `CRYPTO_MODE=single`. `assertSigningKeyMaterialConfigured.ts` refuses ML-DSA and hybrid under `KEY_PROVIDER=aws-kms`. Until the real-KMS run recorded under KM-1 is complete, production records are classical-only, recorded as the CRYPTO-D1 exception.
- **Production path decided (D34, 2026-12-06).** Hybrid through KMS, with the Ed25519 primary in KMS and the ML-DSA-65 secondary in Secrets Manager. The refusal stays until a real-KMS run is recorded.
- **Roadmap.** `docs/CRYPTO_AGILITY_PLAN.md` now carries the phased plan. Where it differs from this draft, this draft governs.
- **Rules 1 to 3 and 6 to 10** remain open, with no change to their status.
