# Decision: Signature envelope for authorizations and approvals (DRAFT)

- **Reference:** D29 (proposed; not decided)
- **Source:** D28 (`docs/ASSURANCE_DECISIONS.md`, option 3, "recommended as a separate decision, D29"), and D30 (`D30-DRAFT.md`, "Still open")
- **Date recorded:** 2026-12-03 (draft); decided in part 2026-12-10
- **Owner:** Pavan Charak
- **Status:** Decided in part on 10 December 2026 (see the owner decision below and `ASSURANCE_DECISIONS.md`, D29). Versions 2 and 3 are on `main`. The open items are listed under Implementation status.

## Question

Execution authorizations, step-up authorizations, approvals and source answers carry one signature under one configured algorithm. Trust records carry a whole-record `signatures` array (D24, D28, D30), so each entry names its algorithm and key. Should these envelopes adopt the same array, so that a deployment can move to a new signature algorithm and still verify envelopes signed under the old one?

## Current state

- `SignedExecutionAuthorization` (`packages/shared/src/domain/execution-authorization.ts`) holds one `signature: string`, with `keyId` and `algorithm` on the envelope. Those two fields are outside the signed payload, so a verifier selects the key by `keyId` and requires it to be trusted for that `algorithm`.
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
2. The date after which version 1 envelopes are refused. Not decided here. Answered in `ASSURANCE_DECISIONS.md`, D29: creation stops at the cutover; verification continues.
3. Whether approvals and source answers move in the same change as authorizations or in a second step.
4. Whether `parmana-connectors` moves in the same release. If not, a release signed under a new algorithm will fail at that endpoint until it does.

## Not changed by this draft

- The frozen cryptographic core. `ArtifactSigner.ts` and the providers are frozen, and this draft changes none of them.
- Trust records (D24, D28, D30).
- Ed25519 as the default signer.

## Owner decision

_Recorded later, 10 December 2026. Owner's words: "Best long term permanent fix", given in answer to where version 2 verifiers get the public key for each `keyId`. Read as: keys are resolved from the D30 signed trust file (`key-validity.json`), which records each key's algorithm and validity window. Not a separate authorization key registry._

_Recorded later, 10 December 2026. Owner's words: "Best long term permanent fix", given in answer to whether approvals, step-up authorizations and source answers move to the version-2 envelope with authorizations. Read as: yes. Approvals and step-up records move to a version-3 approval envelope with a `signatures` array (the approval payload is already at version 2, so "2" is not reused), and source answers move with them. Approver and source keys are no longer restricted to Ed25519: each signature entry names its algorithm and key, verified through the D30 key validity file, exactly as for authorizations. The Ed25519-only rule in `APPROVAL_ARTIFACT_CRYPTO_PROVIDER` and `ED25519_ONLY_CRYPTO_PROVIDER` is removed when the version-3 envelope ships. Not yet implemented._

_Recorded 10 December 2026. Owner's words: "Parmana is not live", then "yes, proceed" to this plan:_

1. **Option 2 adopted,** with a payload version bump (decision 1).
2. **Version 1 is not created from the release.** All signers write version 2 from the release. Version 1 envelopes are still accepted for verification, indefinitely, so existing or archived records keep verifying without re-signing (D32 rule 5). No refusal date is set, since there are no live users to transition.
3. **Authorizations, approvals and source answers move together** in one change (decision 3).
4. **`parmana-connectors` ships in the same release** (decision 4). The owner accepted this on the basis that no live users depend on it.

This supersedes the partial record of 10 December above it.

## Implementation status (11 December 2026)

Recorded from the code on `main` and on the branches named below. Nothing here changes the decision above.

| Step       | What it does                                                                                                                                                                           | State                                                                                                                   |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1a, 1b     | Version 2 types beside version 1; release verifier accepts version 2 (#950, #951)                                                                                                      | On `main`                                                                                                               |
| 2a, 2b, 2c | Per-entry signing and verification with the D30 windows (#948, #949, #952); envelope verifier (#953); gateway (#954)                                                                   | On `main`                                                                                                               |
| 3          | Runtime signs version 2 behind `EXECUTION_AUTHORIZATION_PAYLOAD_VERSION`, default 1 (#955)                                                                                             | On `main`                                                                                                               |
| 4          | Approval envelope version 3 with a `signatures` array (#956)                                                                                                                           | On `main`                                                                                                               |
| 5          | Step-up authorizations version 2 (#957)                                                                                                                                                | On `main`                                                                                                               |
| 6          | Business source answers version 2 (#958)                                                                                                                                               | On `main`                                                                                                               |
| 7          | Maker checker approver registration and approver signing accept ML-DSA-65 keys (#959); the code-configured approver list and the policy approver layer now use the same algorithm rule | On branch `ccr-56be3a77-ya84iu`, no pull request yet                                                                    |
| 8          | Test of the flag-on path, runtime signer to gateway (#960)                                                                                                                             | On `main`                                                                                                               |
| 9          | Execution control test for version 2 (`execution-control-v2.test.ts`)                                                                                                                  | Merged to `ccr-56be3a77-ya84iu` on 19 December 2026 (`2046a6a3`)                                                        |
| 10         | Source answers checked against the D30 source key validity windows                                                                                                                     | Merged on 19 December 2026 (`6f497a06`), on version 2 answers only; the branch's version 1 answer support was not taken |
| 12         | One source answer format and one verifier in the policy layer; version 1 HTTP source answers removed                                                                                   | Merged on 19 December 2026 (`617b8e7a`); its code was already on `main`, so the merge changes no code                   |

**Still open:**

1. Version 1 execution authorizations stop being created when version 2 signing ships (the cutover). They stay verifiable indefinitely; no refusal date is set, because issued records must keep verifying. See the decision in `ASSURANCE_DECISIONS.md`, D29.
2. `AuthorizationVerifier` in `packages/crypto` still checks version 1 only, against one configured `PRIMARY_SIGNATURE_PROVIDER`. The release verifier, the envelope verifier and the gateway accept version 2.
3. Steps 9, 10 and 12 were merged on 19 December 2026 (owner's words: "best long term permanent fix"). Step 11 was superseded by step 12 and is not merged.
4. Offline: `parmana-verifier` checks the authorization's own signature in `verifyAuthorizationSignature` (version 1 and version 2). Version 2 also applies the D30 downgrade guard: a trusted key that was valid at `authorizedAt` must have signed, so a removed entry is refused. The record verdict of `verifyExecutionTrustRecord` refuses a record whose embedded authorization fails; a record with no authorization is reported as not checked, not refused, because core omits it for a transaction that never executed. Branch `ccr-56be3a77-ya84iu` in `parmana-verifier` (commits `812f768`, `8f88c38`, `094ad8d`), pushed, not merged. Approvals are checked offline under D39 (`628fbb1`, `e4eb514`, `84916ba`). Step-up authorizations and source answers are checked offline under D40 (`parmana-verifier` commits `2928791` and `ae05963`, Node and Python, pushed, not merged). A whole record with a source answer on its authorization verifies offline with the script-built vector (core `81cb0cba`). A record produced by `RuntimeEngine` in a unit test also verifies offline (version 1 authorization, test source and approver). The resolver no longer drops `sourceAnswer` when `sourceProof` is absent (fixed 19 December 2026). Still open: the HTTP source and production keys are not yet exercised by a runtime check.
5. The approver list configured in code (`packages/api/src/bootstrap/codeApprovalIssuers.ts`) and the policy approver layer (`packages/policy/src/v2/approvals.ts`) now take each key's algorithm from its own type, through `algorithmOfKey` in `@parmana/crypto`. Approver keys may be Ed25519 or ML-DSA-65 everywhere. Owner's words, 19 December 2026: "technology agnostic long term permanent fix".
6. Approval signatures are still checked in the policy layer's own format (`packages/policy/src/v2/approvals.ts`, Ed25519 or ML-DSA-65 through the one algorithm rule). Production refuses that path today.
