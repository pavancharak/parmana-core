# Decision: Determinism boundary between authorization verdicts and cryptographic evidence (DRAFT)

- **Reference:** D35 (proposed; not yet numbered in `ASSURANCE_DECISIONS.md`)
- **Source:** review of how the signing path builds payloads, prompted by the question of where determinism ends once post-quantum primitives (FIPS 203, FIPS 204) are in use. Builds on D28, D29, D30, D32 and D34.
- **Date recorded:** 2026-12-10 (draft; not decided)
- **Owner:** Pavan Charak
- **Status:** Decided on 10 December 2026 (`ASSURANCE_DECISIONS.md`, D35). Implementation is open: the clock and identifiers are injected (#945, #947), but decision identity is not yet separated from issuance evidence.

## Question

Parmana's authorization decisions must be deterministic: the same declared authority, policy, context and inputs must produce the same outcome. Post-quantum signing and key generation use randomness. Where exactly does determinism end, and how should the signing path be structured so that randomness never decides whether an action is authorized, and so that a decision can be replayed and its evidence checked?

## Findings

Checked against the code on branch `ccr-56be3a77-ya84iu` at commit `9b5a3a6`:

- **Identifiers and the clock are minted inside the payload builder.** `AuthorizationSigner.buildPayload` (`packages/crypto/src/AuthorizationSigner.ts`, around lines 112 to 125) sets `issuedAt = new Date()`, `authorizationId = randomUUID()` and `nonce = randomUUID()` in the same object that is then signed. Signing the same decision twice gives different payload bytes, a different content hash and a different `authorizationId`.
- **The same pattern appears elsewhere.** `ExecutionIntentBuilder` (`packages/runtime/src/ExecutionIntentBuilder.ts`, lines 39 and 42), `RefusalRecordBuilder` (`packages/runtime/src/RefusalRecordBuilder.ts`, lines 43 and 46), `ApprovalArtifactCrypto` (`packages/crypto/src/ApprovalArtifactCrypto.ts`, lines 82 to 105) and `PolicyChangeStepUpAuthorizationCrypto` (lines 59 and 64) each read the clock or generate random identifiers in the code that produces the signed content.
- **The ML-DSA signing mode is not pinned by the code.** `Dilithium3SignatureProvider` does not state whether signing is hedged (fresh randomness per signature) or deterministic. The behaviour therefore depends on the Node and OpenSSL build. This has not been verified against Node 24 with OpenSSL 3.5 in this draft.
- **Replay protection depends on `nonce` being unique per issuance.** Any change must keep that property.
- **Ownership.** `packages/crypto/` requires owner review under CODEOWNERS. The frozen-core list (`docs/assurance/FROZEN_CORE.md`) does not yet name `AuthorizationSigner.ts`, but a change to evidence identity needs an owner decision either way.

## Where determinism ends

| Layer                                                                    | Required behaviour                                                                  | Current state                                                                                                       |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Verdict (the authorization decision)                                     | Pure function of policy, authority, context and inputs. No clock and no randomness. | Verdict logic is separate, but the authorization payload that carries it is built with a clock read and random IDs. |
| Decision identity (the canonical decision payload)                       | Byte-identical for identical inputs. Its hash is the decision's identity.           | Not separated from issuance data today.                                                                             |
| Issuance envelope (`issuedAt`, `nonce`, signature, algorithm and key ID) | May vary per issuance. Recorded, never used to decide.                              | Mixed into the signed payload.                                                                                      |
| Verification                                                             | Deterministic. Depends only on recorded algorithm, key ID and bytes.                | Deterministic.                                                                                                      |

Post-quantum primitives do not put randomness into the verdict. The problem is that the signed payload carries issuance data (time, random ID, nonce) alongside the decision, so the decision's evidence is not reproducible.

## Options considered

1. **Document the randomness and keep the payloads as they are.** Simplest. It does not allow replay to produce the same evidence, and it leaves the invariant untestable.
2. **Split decision identity from issuance (recommended).** The canonical decision payload contains only decision content and is hashed to give a deterministic decision identity. Issuance data (`issuedAt`, `nonce`, signatures) goes in an envelope around it, recorded and verified but never read by the decision. The clock and the random source are injected ports, not reads inside the builder.
3. **Make every ML-DSA signature deterministic.** Not sufficient on its own. It removes randomness from signing, but identifiers and the clock would still make re-issued evidence differ. Hedged signing also protects against fault and side-channel attacks that deterministic signing does not, so the mode should be chosen per artifact, not globally. Also not available through the public API in this build (see the check below), so it would need a separate implementation path.

## ML-DSA signing mode check (10 December 2026)

Run on this repository's CI-equivalent local environment: Node v24.23.0, OpenSSL 3.5.9, `crypto.generateKeyPairSync("ml-dsa-65")` and `crypto.sign(null, message, key)`. A throwaway script outside the repository. Its output was read directly; nothing was inferred.

- **Default signing is hedged.** Two signatures over the same message differ (3309 bytes each). Both verify against the public key. A signature over a different message does not verify.
- **`deterministic: true` is silently ignored.** Passing `{ key, deterministic: true }` to `crypto.sign` gives two different signatures and raises no error. A caller who relies on it would not know that it has no effect.
- **A `context` option makes no difference.** An empty context also gives two different signatures.
- **The repository uses the default.** `packages/crypto/src/providers/signature/Dilithium3SignatureProvider.ts` calls `sign(null, Buffer.from(data), privateKey)` with no options. Every ML-DSA signature in the repository is therefore hedged.

**Consequence.** Byte-reproducible evidence cannot rely on ML-DSA signature bytes through the public Node API in this build. Reproducibility must come from the canonical decision payload hash (the decision identity in option 2), with the signature treated as an attached proof. Deterministic ML-DSA would need a lower-level path, such as OpenSSL provider parameters. That path has not been tested and is not decided here.

**Not verified by this check.** Other Node versions and OpenSSL builds; the behaviour of the KMS path (which does not sign ML-DSA, per `CRYPTO_AGILITY_PLAN.md`); and whether a lower-level deterministic path exists and is safe to use.

## Recommendation

Adopt option 2, with these rules:

1. **Decision identity is deterministic.** Compute the decision identity as the hash of a canonical decision payload that holds only decision content: policy name, version and content hash, signals hash, business transaction ID, decision outcome, authority grant, context digest and executable-content hash. It must not contain `issuedAt`, `nonce` or any random value.
2. **Issuance data lives in an envelope.** `issuedAt`, `nonce`, `signedAt`, the algorithm and key ID, and the signatures sit outside the decision payload. The decision never reads them.
3. **The nonce stays random per issuance.** It is the replay control. It must not be derived from the decision content, because that would make two issuances of the same decision indistinguishable to a replay check.
4. **Inject the clock and the random source.** Builders take `now: () => Date` and `random: () => Uint8Array` as parameters. Tests supply fixed values.
5. **Pin the ML-DSA signing mode per artifact, and record it.** Each signature records whether it was hedged or deterministic. The choice is a decision entry, not a default. Reproducibility-critical evidence may use deterministic mode; the default for other evidence stays hedged unless the owner decides otherwise.
6. **Keep old records verifiable.** The change is a payload version bump under D29 option 2, with a dated transition. Existing records are not re-signed (D32 rule 5).

## Invariants to test

These should be tests, not documentation alone:

- **I1 (decision reproducibility).** With fixed policy, authority, context, inputs and injected clock, the canonical decision payload bytes and the decision identity are identical across runs.
- **I2 (randomness isolation).** Changing the injected random source or the nonce changes the envelope bytes only. The decision identity and the verdict are unchanged.
- **I3 (verification independence).** A verifier's outcome depends only on the recorded algorithm, key ID and bytes. Two verifiers with different configurations reach the same result for the same record.
- **I4 (no ambient inputs).** The decision function runs with an RNG and a clock that throw when called, and still produces its verdict.

## Open decisions for the owner

1. **Adopt the split (option 2)?**
2. **Does a re-issued decision keep the same `authorizationId`?** If yes, `authorizationId` becomes a decision identity and the nonce carries issuance identity. If no, `authorizationId` stays per issuance and only the decision hash is deterministic. The answer changes what a customer can compare across re-issues, so it needs an explicit decision.
3. **ML-DSA signing mode per artifact.** Which artifacts must be byte-reproducible (deterministic mode), and which keep hedged mode? Note from the 10 December check: deterministic mode is not available through the public Node API, so choosing it means choosing a lower-level implementation path first.
4. **Timing of the payload version bump.** It should be coordinated with D29 option 2 so that authorizations, approvals and step-up records move together.

## Effect on the documents

If adopted, these documents would change. None is changed by this draft.

| Document                              | Change                                                                                                   |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_DECISIONS.md`         | New entry D35, with the owner's answers to the open decisions.                                           |
| `docs/CRYPTO_AGILITY_PLAN.md`         | New gap: issuance data is mixed into signed payloads. Add a phase for the split and the invariant tests. |
| `docs/site/cryptography/overview.mdx` | State the decision and envelope boundary and the ML-DSA mode policy, once implemented.                   |
| `docs/assurance/FROZEN_CORE.md`       | Decide whether `AuthorizationSigner.ts` joins the frozen list.                                           |

## Not changed by this decision

- The verdict logic and the policy engine.
- Any existing record, signature, nonce or archived key.
- The D30 validity-window mechanism and the D34 production path.
- The frozen-core manifest.

## Next steps once adopted (not started)

1. Add invariant tests I1 to I4, which fail on the current code. Confirm the failures show the clock and random-ID reads.
2. Implement the split behind a payload version, with fixture records for the old and new versions verified in CI.
3. ~~Check the ML-DSA signing mode on Node 24 with OpenSSL 3.5, and record the result in the decision entry.~~ Done on 10 December 2026; see "ML-DSA signing mode check" above. Still open: whether a lower-level deterministic path exists and is safe.
4. Add a CI check that fails rather than skips the ML-DSA tests on the crypto packages, as `CRYPTO_AGILITY_PLAN.md` already requires.
