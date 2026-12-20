# Cryptographic agility plan for Parmana evidence

- **Status:** roadmap. The decision is in [`docs/assurance/D32-DRAFT.md`](assurance/D32-DRAFT.md) (rules 4 and 5 adopted; the others open). Where this plan and D32 differ, D32 governs.
- **Last checked against the code:** 2026-12-06 (branch `claude/happy-mccarthy-lk2qbv`).
- **Scope:** signed trust records, receipts, execution authorizations, approvals and step-up authorizations.

## Context

The joint statement from ONCD, NSA and CISA (2 December 2026) says that recent advances have implications for some cryptography in use, and that the government's current assessment is that they do not present an immediate, widespread threat. It does not name algorithms. Parmana's evidence must stay verifiable for years, so the migration path has to exist before it is needed.

This plan is a migration path, not a response to a named vulnerability. Nothing here should be presented as doing otherwise.

## Principles

These are the standing rules in D32. Rules 1 to 3 and 6 to 10 are open, so the principles below are proposals until the owner decides them.

1. Every signature names its algorithm and key ID. Verification uses the recorded values, never the current configuration. Unlisted algorithms are refused, not skipped.
2. The record's hash algorithm is explicit and covered by the signatures.
3. The content hash does not depend on any signature algorithm.
4. Every record is signed hybrid (classical and post-quantum) from the first record. No classical-only record is created. A classical key is retired through its validity window (D30), not by a code change.
5. Never re-sign history. Retired public keys stay in the trust archive.
6. Declared algorithms have implementations and test vectors, or they are not declared.
7. KMS must not be enabled for hybrid signing until ML-DSA is supported there.
8. Changing algorithms is a configuration and decision change, not an evidence-format change.

## Where things stand

| Area                                 | Status                                                                                                                                                                                                                                                | Evidence                                                                                         |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Enabled signature algorithms         | `ed25519` and `ml-dsa-65` only. Unimplemented values removed.                                                                                                                                                                                         | PR #901, `packages/shared/src/config/CryptoAlgorithms.ts`                                        |
| Test vectors for declared algorithms | Not checked by CI.                                                                                                                                                                                                                                    | D32 rule 6 status                                                                                |
| Hash algorithm                       | `sha256` only. `hashAlgorithm` in the v3 record is covered by D28.                                                                                                                                                                                    | D28, `docs/site/cryptography/overview.mdx`                                                       |
| Hybrid signing                       | Supported with local keys (`CRYPTO_MODE=hybrid`). Verification requires every entry to pass.                                                                                                                                                          | `packages/shared/src/config/Doctor.ts`                                                           |
| Key validity windows (D30)           | Phases 1, 1b and 2 done: signed `key-validity.json`, per-algorithm verification, offline verifier.                                                                                                                                                    | `packages/crypto/src/KeyValidityStore.ts`, `OfflineVerifier.ts`                                  |
| KMS                                  | `KEY_PROVIDER=aws-kms` refuses ML-DSA and refuses `CRYPTO_MODE=hybrid`.                                                                                                                                                                               | `packages/api/src/bootstrap/assertSigningKeyMaterialConfigured.ts`                               |
| Production                           | Signs through KMS (`alias/parmana-prod`) in `CRYPTO_MODE=single`, so production records are classical-only today. Recorded as an exception (CRYPTO-D1).                                                                                               | `docs/assurance/OPEN_ITEMS.md` PROD-1, `docs/internal/decisions/DECISION-CRYPTO-MODE-DEFAULT.md` |
| Authorizations, approvals, step-up   | Version 2 and 3 envelopes carry a `signatures` array, each entry checked under its own algorithm (D29). Version 1 authorizations are still checked against one configured algorithm, and they stay verifiable after the cutover to version 2 signing. | `docs/site/cryptography/overview.mdx`, D29 draft                                                 |
| Trusted timestamp (D32 rule 5)       | Not built. No timestamp source.                                                                                                                                                                                                                       | D32 owner decision                                                                               |
| Postgres TLS                         | `sslmode` and `PARMANA_DATABASE_CA_FILE` are checked by the Doctor.                                                                                                                                                                                   | `Doctor.ts`                                                                                      |

## Gaps this plan must close

1. **Production is classical-only.** D32 rule 4 is adopted, but production signs with Ed25519 through KMS in single mode. KMS cannot sign ML-DSA or hybrid. Closing this requires phase 3, and the owner must decide the production path (see open decisions).
2. **Version 1 authorizations use one algorithm.** Version 2 authorizations, approvals, step-up and source answers already carry a `signatures` array (D29, steps 1 to 7 on `main`). Version 1 authorizations are still verified under one configured algorithm, they stop being created at the cutover to version 2 signing, and they stay verifiable.
3. **Test coverage per declared algorithm.** Closed. `packages/crypto/tests/unit/approval-key-algorithm.test.ts` checks that every declared algorithm has a provider, recognises its keys, and round-trips a signature. Every signature dispatch now goes through `SignatureAlgorithmRule.ts`, and `algorithm-literal-ratchet.test.ts` stops new literals from appearing. Known-answer vectors per algorithm are in CI: `packages/crypto/tests/vectors/signature-algorithms.json`, checked by `signature-algorithm-vectors.test.ts`, which fails if a declared algorithm has no vector. Regenerate with `npm run generate:algorithm-vectors`. ML-DSA suites no longer skip: `vitest.global-setup.ts` fails the run when ML-DSA-65 is unavailable, unless a local developer sets `PARMANA_ALLOW_ML_DSA_SKIP=1` (CI refuses it).
4. **No trusted timestamp source.** Rule 5's anchoring is not built.

## Phases

| Phase                                 | What it involves                                                                                                                                                                                                                                                                                     | Exit check                                                                            |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 0. Reconcile documents                | This plan is the roadmap; D32 is the decision. The FIPS names are: FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA).                                                                                                                                                                         | One set of rules, cross-referenced from the overview page.                            |
| 1. Inventory                          | List every use of cryptography: signing, hashing, key storage (local files and KMS), TLS to Postgres, and any JWT verification with an algorithm allowlist.                                                                                                                                          | A reviewed list with an owner for each entry.                                         |
| 2. Self-describing records (D28, D29) | Land `hashAlgorithm` in the v3 record (D28). Move authorizations, approvals and source answers to the same `signatures` array (D29 option 2), with a payload version bump. Done on `main` for the four record kinds, version 1 authorizations are not created after the cutover but stay verifiable. | Every signed artifact names its algorithm and hash and verifies from recorded values. |
| 3. KMS path (D34)                     | Finish the `PARMANA_HYBRID_KMS` path: Ed25519 primary in KMS, ML-DSA-65 secondary in Secrets Manager. Verify on a real AWS KMS key (KMS-1, SM-1 full startup and denial checks). Then decide the default (KM-1). Keep the refusal until then.                                                        | A decision entry, and the Doctor reflects it.                                         |
| 4. Migration tests                    | Fixture records signed under each algorithm, verified after every configuration change and key rotation. Cover tampered algorithm, unknown key and expired key cases. Add a CI check that every declared algorithm has test vectors.                                                                 | Fixtures pass in CI.                                                                  |
| 5. Retirement and history             | Dated decision entries for each algorithm's introduction, hybrid period and retirement. Retired keys kept in the trust archive. Trusted timestamp source chosen, or recorded as an open risk.                                                                                                        | Each algorithm has a decision entry.                                                  |
| 6. Transport                          | Postgres connections use `sslmode=verify-full` with the CA in `PARMANA_DATABASE_CA_FILE`. Runbook for CA rotation. Post-quantum TLS key exchange depends on the Node and OpenSSL versions shipped, so it is tracked, not built.                                                                      | Runbook exists. Node 24 with OpenSSL 3.5 is the tested runtime.                       |

## Testing note

On Node 22, ML-DSA and hybrid tests skip themselves. A skipped test is not a passed test. CI on the crypto packages must run on Node 24 with OpenSSL 3.5 and fail, not skip, when those tests cannot run.

Signed-record vectors (phase 4): `packages/approval/tests/vectors/signed-records.json` holds one source answer (version 2) and one approval (version 3) for each declared algorithm, regenerated with `npm run generate:signed-record-vectors`. The test in `packages/approval/tests/unit/signed-record-vectors.test.ts` runs on every CI run and covers:

- verify, tampered payload, downgrade to another algorithm, and a signature from a different key;
- key lifecycle: a window that ended before signing, a compromised key, a revoked key, and an unrelated key rotated in (the old record still verifies).

The vectors are not regenerated when keys rotate: a rotation adds a key and leaves recorded signatures unchanged. Regenerate only when the signed format changes.

Unknown-key refusal is covered too. **Phase 4 is closed as of 19 December 2026 (D38).**

## Open decisions for the owner

1. **Production path. Resolved by D34:** hybrid through KMS, with the Ed25519 primary in KMS and the ML-DSA-65 secondary in Secrets Manager. Enabling it by default still waits for a recorded real-KMS verification (KM-1).
2. **Timestamp source** for D32 rule 5.
3. **Retention periods** for execution records under customer rules. (Open question in the earlier plan.)
4. **Downstream verifiers.** Do partner banks and verifiers support ML-DSA-65 today? This sets the rollout date for hybrid.
5. **Retirement authority.** Who decides to retire an algorithm, and on what timeline?
6. **Permanent verifier policy.** The proposed mechanism for gaps 2 and 4 (signed policy with phases, judged by signing time once a timestamp exists, and no per-call options) is in [D37-DRAFT.md](assurance/D37-DRAFT.md), built on [VERIFIER-POLICY.md](internal/designs/VERIFIER-POLICY.md). Proposed, not decided.
7. **AWS KMS supports ML-DSA** (announced June 2025). The repo's assumption in D34 and in this plan is out of date. Revised target: ML-DSA-65 in KMS, after an interop test. Owner decision needed. See [updates/2026-12-11-kms-ml-dsa-finding.md](assurance/updates/2026-12-11-kms-ml-dsa-finding.md).

## Exit criteria

- Every signed artifact, including authorizations and approvals, names its algorithm and hash and verifies from recorded values.
- Production signing is hybrid, or a recorded exception with an approver and a review date exists.
- Fixture records for each algorithm pass in CI on Node 24, with no skips.
- Each algorithm has a dated decision entry.
- The overview page and D32 agree with the code.
