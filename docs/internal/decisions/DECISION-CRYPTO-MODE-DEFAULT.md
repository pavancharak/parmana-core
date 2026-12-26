# Decision: default signing mode (CRYPTO_MODE) and the classical-only exception

> **Note (2026-12-26):** operator runbooks named in this record (`docs/internal/runbooks/<NAME>.md`) are no longer in this repository. They moved to the private `parmana-docs` repository, under `internal/runbooks/`. See `docs/internal/RUNBOOKS-MOVED.md`. The text below is unchanged.

- **Reference:** CRYPTO-D1
- **Source:** ADR-0016 (whole-record signature, schema version 3); `docs/internal/runbooks/SCHEMA-V3-ROLLOUT.md`; `packages/shared/src/config/ConfigValidation.ts`; `packages/crypto/src/VerificationCrypto.ts`
- **Date recorded:** 2026-12-01
- **Owner:** Pavan Charak
- **Status:** proposed. No owner decision yet.

## Question

The default `CRYPTO_MODE` is `single`. In that mode the server accepts one signature, for the configured primary algorithm (Ed25519 by default), so a record with only a classical signature verifies. Should the default change to `hybrid`, which requires both Ed25519 and ML-DSA-65, and if not, what governs the classical-only exposure in the meantime?

## Options considered

1. **Switch the default to `hybrid` now.** Rejected for now. The owner's position is that hybrid is not ready, and the prerequisites below are not met. The switch would also break KMS deployments, because `CRYPTO_MODE=hybrid` with `KEY_PROVIDER=aws-kms` is not verified against a real key (`PARMANA_HYBRID_KMS`, `packages/shared/src/config/Doctor.ts`).
2. **Keep `single` as the default, with a visible exception and a dated review.** Recommended. Doctor warns when a production deployment runs `single`. Each deployment that runs `single` is recorded in the exception register below, with an approver and a review date.
3. **Keep `single`, with no warning and no register.** Rejected. The exposure would be invisible.

## Recommendation

Option 2, with the exit criteria below. A verifier policy file should also be added, with `ed25519` as the required set for now. Once it exists, moving to hybrid is a change to one versioned file, not to the record format or the verifiers. This is the crypto-agility requirement from the Parmana threat assessment.

## Exit criteria for changing the default to `hybrid`

All of these must hold. The owner decides the switch once they do.

1. The `PARMANA_HYBRID_KMS` path is verified against a real KMS key.
2. The ML-DSA-65 key custody meets the conditions in `SCHEMA-V3-ROLLOUT.md`.
3. The public claim about ML-DSA (Anthropic, reported 30 Nov 2026 in the Guardian) is resolved from the primary paper, not from press coverage. Anthropic's own 28 Jul 2026 post reports attacks on HAWK and reduced-round AES, and does not attack ML-DSA. The two sources conflict, and that conflict is unresolved.
4. The verifier policy file exists, and both the TypeScript and Python verifiers enforce it.

## Owner decision

Pending. The owner's comment on 2026-12-01: "hybrid is not ready."

## Implementation status (2026-12-01)

Done, on branch `claude/amazing-wright-yzoy50`. Commits are pending on the owner's machine, because the local commit check requires Node 24.

- **Doctor warning.** `checkClassicalOnly` in `packages/shared/src/config/Doctor.ts` warns when `CRYPTO_MODE` is `single` or unset in a production run. It is a warning, not a failure. Tests: `packages/shared/tests/unit/doctor.test.ts`, the block titled "classical-only signing in production (CRYPTO-D1)". 57 of 57 pass on Node 22.
- **Negative tests for downgrade and stripping.** `packages/crypto/tests/unit/schema-downgrade-negative.test.ts`: 11 tests, Ed25519 only, passing on Node 22. They cover a relabelled schema version 2, a version 2 record with only the legacy signature, a stripped or empty `signatures` array, an unsupported algorithm name, a duplicated algorithm, a changed signed field, and the hybrid cutover for single-entry records. One test documents a limit rather than a defence: a backdated record is accepted when the cutover is judged from `createdAt`.
- **Runbook.** `docs/internal/runbooks/DOCTOR.md` lists the new warning in the production-rules table and in the status table.
- **Corrections.** `docs/internal/runbooks/SCHEMA-V3-ROLLOUT.md` no longer offers a rollback to schema version 2. ADR-0016 has a dated amendment (2026-12-01) that corrects its 2026-11-20 amendment.

Not done, and not decided here:

- The verifier policy file that lists the required signatures. Both verifiers should read it.
- Removal of old record-format references in tests and scripts. The published conformance vectors stay as they are.
- Verification of the KMS hybrid path against a real key.
- Answered 2026-12-01: `CRYPTO_MODE=single` does write a `signatures` array, with one classical entry. The ADR amendment of 2026-11-20 was wrong, and ADR-0016 has a second amendment that corrects it.
- A trusted timestamp for records, so the cutover cannot be bypassed by backdating.

## Recommended answers to the open questions (proposed, not decided)

- **Default and end state.** Hybrid (Ed25519 plus ML-DSA-65) during transition, ML-DSA-65 only as the end state. The default changes to ML-DSA-65 only once KMS support and the verifier work (G-121) are done, not before.
- **Review date for exceptions.** 90 days from approval. The Doctor check should fail once the date passes, so an exception cannot run unnoticed.
- **Anthropic's ML-DSA claim.** Read the primary paper before relying on any press report. Record the answer, and the date it was read, in this record. Until then the claim stays unresolved.
- **Timestamp on every record.** Recommended, because it is the only durable fix for backdating. It is tracked in `docs/internal/designs/VERIFIER-POLICY.md`, section 7, question 10.

## Exception register: classical-only deployments

| Deployment      | Mode | Approved by | Reason | Review date | Status |
| --------------- | ---- | ----------- | ------ | ----------- | ------ |
| _none recorded_ |      |             |        |             |        |

A deployment that runs `CRYPTO_MODE=single` is not compliant with this decision until a row exists for it. The review date is set by the owner. No default is assumed.

## Effect on the documents

| Document                                                       | Change                                                                                                   |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `docs/internal/DECISION-REGISTER.md`                           | Add CRYPTO-D1 as proposed, with the owner review date not yet set.                                       |
| `docs/internal/runbooks/SCHEMA-V3-ROLLOUT.md`                  | None in this decision. The rollback section was corrected separately (see the commit that corrected it). |
| `packages/shared/src/config/Doctor.ts`                         | Implemented: warns on `CRYPTO_MODE=single` in production (`checkClassicalOnly`).                         |
| `docs/internal/runbooks/DOCTOR.md`                             | Lists the new warning, in the production rules and the status table.                                     |
| `packages/crypto/tests/unit/schema-downgrade-negative.test.ts` | New: negative tests for schema-version downgrade and signature stripping.                                |

## Not changed by this decision

- The default stays `single`.
- The published conformance vectors (`tests/conformance/vectors/parmana-core-5.0.0.json`) are not changed.
- ADR-0016's schema version 3 rules are not changed.
