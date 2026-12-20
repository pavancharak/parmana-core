# Documentation update: AWS KMS supports ML-DSA, which changes the D34 blocker

- **Date:** 2026-12-11
- **Trigger:** owner instruction "Go" after the recommendation to keep both signing keys under one custody boundary.
- **Branch:** `claude/new-session-k7el7k`. Documentation only.

## Finding

The repository assumes AWS KMS cannot sign with ML-DSA:

- `docs/CRYPTO_AGILITY_PLAN.md`, "Where things stand": "`KEY_PROVIDER=aws-kms` refuses ML-DSA".
- `docs/ASSURANCE_DECISIONS.md`, D34: the ML-DSA-65 secondary is held in Secrets Manager, not KMS.
- `docs/assurance/D37-DRAFT.md`: "Post-quantum signing is therefore local-key only" (D34, rule 7 of D32).

Public AWS material says otherwise. AWS announced ML-DSA signing in KMS in June 2025, using the existing `CreateKey` and `Sign` APIs.

- Key specs: `ML_DSA_44`, `ML_DSA_65`, `ML_DSA_87`, with the `ML_DSA_SHAKE_256` signing algorithm.
- RAW signing is capped at 4 KB. Larger messages use an externally computed μ value, which gives the same signature for the same message and key.
- Keys and operations run in FIPS 140-3 Level 3 validated HSMs.
- Regional availability was not confirmed, and must be checked before use.

Sources (public AWS pages, read through web search, not fetched in full):

- [AWS KMS adds support for post-quantum ML-DSA digital signatures](https://aws.amazon.com/about-aws/whats-new/2025/06/aws-kms-post-quantum-ml-dsa-digital-signatures)
- [ML-DSA keys in AWS KMS (Developer Guide)](https://docs.aws.amazon.com/kms/latest/developerguide/mldsa.html)
- [How to create post-quantum signatures using AWS KMS and ML-DSA (AWS Security Blog)](https://aws.amazon.com/blogs/security/how-to-create-post-quantum-signatures-using-aws-kms-and-ml-dsa)

## What is not verified

- Whether the repository's ML-DSA-65 implementation (`packages/crypto/src/support/MlDsaSupport.ts`, `Dilithium3SignatureProvider.ts`) produces signatures that verify against KMS's `ML_DSA_65` with `ML_DSA_SHAKE_256`. The variant, the context string and the message encoding must match. Not checked in this change.
- Current regional availability of ML-DSA keys in the AWS account the project uses.
- Whether KMS's hybrid path needs the external μ mode for records above 4 KB. The repo already handles a 4 KB limit for Ed25519 (`SignatureCommitment.ts`).

## Effect on the documents

- `docs/assurance/D37-DRAFT.md`: dated note added. The D34 decision is unchanged; the note records the new finding and the revised recommendation.
- `docs/CRYPTO_AGILITY_PLAN.md`: open decision 7 added.
- This file records the finding.

## Not changed

- No code. The refusal in `packages/api/src/bootstrap/assertSigningKeyMaterialConfigured.ts` and the Doctor checks stay. Lifting them needs an owner decision and an interop test first.
- D34 and D32 rule 7 are not rewritten. A dated correction is added instead, as `CLAUDE.md` requires for earlier entries.
- Production configuration, PROD-1 and CRYPTO-D1.

## Open items

1. Owner decision: target KMS for ML-DSA-65, so both keys share one custody boundary, instead of Secrets Manager.
2. Interop test: sign with KMS `ML_DSA_65` and verify with the repository verifier, and the reverse, before any code change. Record the result in `ASSURANCE_RESULTS.md`.
3. Confirm regional availability in the production account.
4. Prettier check not run. Run before merging.
