# Decision: Permanent verifier policy for signature algorithms (DRAFT)

- **Reference:** D41 (proposed; not yet numbered in `ASSURANCE_DECISIONS.md`)
- **Source:** owner request for the best long-term permanent fix for signature algorithm agility. The mechanism is designed in [`docs/internal/designs/VERIFIER-POLICY.md`](../internal/designs/VERIFIER-POLICY.md). Builds on D29, D30, D32 and D34.
- **Date recorded:** 2026-12-11 (draft; not decided)
- **Owner:** Pavan Charak
- **Status:** Partly decided. Owner decision 1 (phase 1 is hybrid from the first record) is recorded in `ASSURANCE_DECISIONS.md` as D41, decided 11 December 2026. Owner decisions 2 to 6 are open. No code, policy file, key or further decision register entry has been created. The crypto core is frozen ([`FROZEN_CORE.md`](FROZEN_CORE.md)), so no implementation starts without owner review.

## Question

Which party decides which signatures a record must carry, and how is that decided later, so that:

- the answer never depends on the record's own content or on current configuration;
- retiring a classical algorithm does not make existing evidence invalid; and
- a backdated record cannot be moved into a weaker rule?

## Findings

Checked against branch `claude/new-session-k7el7k` at commit `b350221`. No tests were run for this draft.

1. **The offline verifier's requirement depends on an optional caller argument.** `packages/crypto/src/OfflineVerifier.ts` lines 217 to 226 require both signatures only when `hybridRequiredFrom` is passed. Without it, one valid entry is enough. D32 says "verification already requires every signature entry to pass." That holds for the entries a record lists. It does not hold for a required set, because a record can list one entry and pass.
2. **The cutover is compared with `createdAt`, which a classical-key holder can backdate.** The same file, lines 221 to 222, compares the cutover with the signed `createdAt`. [`VERIFIER-POLICY.md`](../internal/designs/VERIFIER-POLICY.md) section 1 makes the same point.
3. **Version 1 authorizations are checked against one configured algorithm.** `AuthorizationVerifier` in `packages/crypto` checks version 1 only, against `PRIMARY_SIGNATURE_PROVIDER` ([`OPEN_ITEMS.md`](OPEN_ITEMS.md), AUTH-MIG).
4. **No trusted timestamp exists.** Judging a record by its signing time needs one. D32 rule 5 and [`CRYPTO_AGILITY_PLAN.md`](../CRYPTO_AGILITY_PLAN.md) both record that it is not built.
5. **A design exists but is not decided.** `VERIFIER-POLICY.md` is marked proposed, and its seven open questions are unanswered.
6. **Two owner positions conflict on phase 1.** D32 rule 4 says every record is hybrid from the first record, with no classical-only record. `VERIFIER-POLICY.md` section 3 starts phase 1 at Ed25519 only. Its question 3 says "The owner has confirmed the plan: Ed25519 now, hybrid during transition." The two cannot both be the starting state.
7. **Production signs classically only** (`OPEN_ITEMS.md`, PROD-1).

## Options considered

1. **Keep per-call options and document them.** Rejected. The caller decides the strength of the check, so a forgotten option weakens it silently.
2. **Signed verifier policy with phases, judged by signing time once a timestamp exists.** This is the design in `VERIFIER-POLICY.md`. Until the timestamp exists, each record is judged by the latest phase in force at verification time. Recommended.
3. **Judge by `createdAt` now.** Rejected. It is a signed field, so a classical-key holder can backdate it.
4. **Re-sign history at each phase change.** Rejected by D30 and D32 rule 5. It rewrites evidence.

## Recommendation

Adopt option 2 as the permanent mechanism. The points below are part of the recommendation and should be decided together.

- **Both verifiers read one signed policy file.** The policy is versioned and pinned by external verifiers through their own configuration, never through the record or the policy file alone. Verifiers refuse to run without a valid policy.
- **Required sets are phases.** A phase says which algorithms a record must carry and which it may carry, from a given date. Adding a phase is the only way the rule changes. `hybridRequiredFrom` is removed after one release as an alias.
- **Retiring a classical algorithm is a later phase**, with `requiredAlgorithms: ["ml-dsa-65"]`. Until then, every listed algorithm must be present and must verify. This settles the AND-or-OR question as a dated rule: both are required while the classical algorithm is in the required set, and the post-quantum signature alone once the phase that drops it is in force.
- **A trusted timestamp is required before a classical algorithm can be dropped.** Without one, an old record can be judged by the wrong phase. Phase 3 in `VERIFIER-POLICY.md` should not start before the timestamp source is chosen and built.
- **Results distinguish invalid from unverifiable time.** A record that is valid under the phase before a stricter one starts is reported as "signed before phase N, no independent time." It is not reported as invalid. This follows `VERIFIER-POLICY.md` question 6, and its result states need an owner decision before phase 2 is proposed.
- **TypeScript and Python verifiers share test vectors**, so they must agree on every record.

## Owner decisions needed

These stay open until the owner records them. The first three conflict with or extend existing positions.

1. **Phase 1 starting point. Decided 2026-12-11: hybrid from the first record**, as D32 rule 4 says. Recorded in `ASSURANCE_DECISIONS.md` as D41.
2. **Stricter phases and older records.** Should an older record be reported as "signed before phase N, no independent time," as recommended above, or should it fail when a stricter phase starts?
3. **Timestamp authority.** Which RFC 3161 service, and who holds the pin of its certificate? This is `VERIFIER-POLICY.md` question 2 and CRYPTO_AGILITY_PLAN decision 2.
4. **Policy key custody.** A dedicated offline key on a hardware token with a named second custodian, as recommended in `VERIFIER-POLICY.md` question 1.
5. **Who may change phases.** Only the owner, through a decision record and a policy version bump, with phases moving forward only (`VERIFIER-POLICY.md` question 5).
6. **Signed policy in CI.** Should CI reject an unsigned or altered policy file (`VERIFIER-POLICY.md` question 4)?

## Tests proposed, not run

The test list is in `VERIFIER-POLICY.md` section 5: missing policy, bad policy signature, unsupported policy version, missing required algorithm in each phase, disallowed algorithm, a record backdated to an earlier phase, a missing timestamp when one is required, cross-verifier agreement on shared vectors, and a record that cannot change its own required set.

## Effect on the documents

| Document                                                     | Change                                                      |
| ------------------------------------------------------------ | ----------------------------------------------------------- |
| `docs/assurance/D37-DRAFT.md`                                | New. This draft.                                            |
| `docs/assurance/updates/2026-12-11-verifier-policy-draft.md` | New. Documentation update record.                           |
| `docs/assurance/OPEN_ITEMS.md`                               | New row for D41, linking to this draft. AUTH-MIG unchanged. |
| `docs/CRYPTO_AGILITY_PLAN.md`                                | Pointer to this draft from the open decisions section.      |

## Not changed by this decision

- Source code, including the frozen cryptographic core and `frozen-core.manifest.json`.
- `docs/ASSURANCE_DECISIONS.md`. No decision is recorded.
- `docs/internal/designs/VERIFIER-POLICY.md`. Its status is unchanged.
- Existing records, signatures, archived keys and the trust file.
- Production configuration, including PROD-1 and CRYPTO-D1.
- The score policy, the phase exit criteria and the acceptance principles in `ASSURANCE_TESTING_PLAN.md`.

## Dated note (2026-12-11): KMS supports ML-DSA

The blocker for D34 assumed AWS KMS cannot sign with ML-DSA. AWS announced ML-DSA signing in KMS in June 2025. See [updates/2026-12-11-kms-ml-dsa-finding.md](updates/2026-12-11-kms-ml-dsa-finding.md) for the sources and for what is not yet verified. The revised recommendation is to target KMS for the ML-DSA-65 key, after an interop test. The owner has not decided this. D34 is unchanged.
