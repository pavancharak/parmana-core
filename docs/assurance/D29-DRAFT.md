# Decision: Signature envelope for authorizations and approvals (DRAFT)

- **Reference:** D29 (proposed; not decided)
- **Source:** D28 (`docs/ASSURANCE_DECISIONS.md`, option 3, "recommended as a separate decision, D29"), and D30 (`D30-DRAFT.md`, "Still open")
- **Date recorded:** 2026-12-03 (draft; not decided)
- **Owner:** Pavan Charak
- **Status:** Proposed. No code is changed for this draft. The wire format is read by other repositories, so the owner decides before anything changes.

## Question

Execution authorizations, step-up authorizations, approvals and source answers carry one signature under one configured algorithm. Trust records carry a whole-record `signatures` array (D24, D28, D30), so each entry names its algorithm and key. Should these envelopes adopt the same array, so that a deployment can move to a new signature algorithm and still verify envelopes signed under the old one?

## Current state

- `SignedExecutionAuthorization` (`packages/shared/src/domain/execution-authorization.ts`) holds one `signature: string` and no algorithm or key identifier of its own.
- `AuthorizationVerifier` (`packages/crypto/src/AuthorizationVerifier.ts`) verifies that one signature with the single public key the caller passes in. It checks the payload `version` (1 only) and expiry.
- The gateway signs releases with the same signer as authorizations (`GW-2` in `OPEN_ITEMS.md`). The `parmana-connectors` execute endpoint checks an Ed25519 signature over the release, key ID `default`.
- Step-up authorizations, approvals and source answers use the same single-signature pattern (see D28 option 3).

Consequence: after a switch from Ed25519 to ML-DSA-65, an authorization signed under Ed25519 cannot be verified by a server configured for ML-DSA-65, and the trust record D30 now verifies does not cover the authorization it was built from.

## Options considered

1. **Keep the envelope, document it.** No format change. Authorizations stay verifiable only under the configured primary. Smallest change; the migration gap stays open.
2. **Give authorizations the same `signatures` array as trust records (recommended).** Each entry names `algorithm` and `keyId`. Verification dispatches per entry, applies the key validity windows of D30, and applies the downgrade guard. The payload stays as it is. Version the payload (`version: 2`) so old and new envelopes are told apart, and keep accepting version 1 until a stated date.
3. **Re-sign historical authorizations on each migration.** Rejected, as in D30: it breaks the evidence the authorization gave at the time.

## Recommendation

Option 2, with the payload version bumped. It reuses the mechanism D24, D28 and D30 already set up for trust records, so the verifier code path is the same. It changes what gateways, runtimes, approvals and connectors produce and consume, so it is a breaking change and needs a dated transition.

## What changes, by repository

| Repository           | Change                                                                                                                                                                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `parmana-core`       | `SignedExecutionAuthorization` gets `signatures`. Signing (`RuntimeAuthorizationSigner`, `ExecutionRequestBuilder`) writes the array. `AuthorizationVerifier`, `EnvelopeVerifier` and the approval, step-up and source-answer verifiers dispatch per entry and apply the windows. Version 1 is accepted until the stated date. |
| `parmana-connectors` | The execute endpoint verifies the release signature per entry, not a single `default` Ed25519 signature. Needs the same key validity rules.                                                                                                                                                                                    |
| `parmana-verifier`   | None for authorizations, unless the owner wants them verified offline.                                                                                                                                                                                                                                                         |
| Clients and SDKs     | Read the new array. The Python and TypeScript SDK types change.                                                                                                                                                                                                                                                                |

## Decisions the owner needs to make

1. Is this the envelope change, option 2, with a payload version bump?
2. The date after which version 1 envelopes are refused. Not decided here.
3. Whether approvals and source answers move in the same change as authorizations or in a second step.
4. Whether `parmana-connectors` moves in the same release. If not, a release signed under a new algorithm will fail at that endpoint until it does.

## Not changed by this draft

- The frozen cryptographic core. `ArtifactSigner.ts` and the providers are frozen, and this draft changes none of them.
- Trust records (D24, D28, D30).
- Ed25519 as the default signer.

## Owner decision

_Recorded 10 December 2026. Owner's words: "Parmana is not live", then "yes, proceed" to this plan:_

1. **Option 2 adopted,** with a payload version bump (decision 1).
2. **Version 1 is not created from the release.** All signers write version 2 from the release. Version 1 envelopes are still accepted for verification, indefinitely, so existing or archived records keep verifying without re-signing (D32 rule 5). No refusal date is set, since there are no live users to transition.
3. **Authorizations, approvals and source answers move together** in one change (decision 3).
4. **`parmana-connectors` ships in the same release** (decision 4). The owner accepted this on the basis that no live users depend on it.

This supersedes the partial record of 10 December above it.
