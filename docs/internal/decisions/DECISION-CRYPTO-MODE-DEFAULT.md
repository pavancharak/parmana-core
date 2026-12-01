# Decision: default signing mode (CRYPTO_MODE) and the classical-only exception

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

## Exception register: classical-only deployments

| Deployment      | Mode | Approved by | Reason | Review date | Status |
| --------------- | ---- | ----------- | ------ | ----------- | ------ |
| _none recorded_ |      |             |        |             |        |

A deployment that runs `CRYPTO_MODE=single` is not compliant with this decision until a row exists for it. The review date is set by the owner. No default is assumed.

## Effect on the documents

| Document                                      | Change                                                                                                   |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `docs/internal/DECISION-REGISTER.md`          | Add CRYPTO-D1 as proposed, with the owner review date not yet set.                                       |
| `docs/internal/runbooks/SCHEMA-V3-ROLLOUT.md` | None in this decision. The rollback section was corrected separately (see the commit that corrected it). |
| `packages/shared/src/config/Doctor.ts`        | Planned: warn on `CRYPTO_MODE=single` in production. Not yet implemented.                                |

## Not changed by this decision

- The default stays `single`.
- The published conformance vectors (`tests/conformance/vectors/parmana-core-5.0.0.json`) are not changed.
- ADR-0016's schema version 3 rules are not changed.
