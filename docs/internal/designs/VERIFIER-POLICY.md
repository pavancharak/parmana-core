# Design: verifier policy file

Status: **proposed.** No code is written. The owner decides the open questions in section 7 before implementation. **Decided 2026-12-11 (D37):** phase 1 is hybrid from the first record. Question 3 is closed.

Related: `docs/internal/decisions/DECISION-CRYPTO-MODE-DEFAULT.md` (CRYPTO-D1); `docs/internal/designs/POST-QUANTUM-MODE.md` (decision 1: ML-DSA-only signing is required); ADR-0016 (schema version 3); `docs/internal/runbooks/DOCTOR.md`.

---

## 1. The problem

Both verifiers decide which signatures are required from the record itself:

- The TypeScript offline verifier (`packages/crypto/src/OfflineVerifier.ts`, `verifyEnvelope`) accepts one or two entries, each named `ed25519` or `ml-dsa-65`, and checks only the ones present.
- The Python verifier (`python/parmana/crypto/offline_verifier.py`, `_verify_envelope`) does the same.
- Both apply the hybrid cutover only when the caller passes `hybridRequiredFrom` (`hybrid_required_from` in Python). Without it, one valid signature is enough.
- The cutover is compared against `createdAt`, which is a signed field. A forger who holds the classical key can backdate it.

So a stored record can say what it needs, and a caller who forgets an option gets weaker checks. The rule belongs with the verifier, not with the record.

## 2. The design

A **policy file** that the verifier loads, checks, and enforces. It is version-controlled, signed by the owner's key, and pinned by each external verifier.

### 2.1 What the policy says

```json
{
  "policyVersion": 1,
  "schemaVersion": 3,
  "phases": [
    {
      "validFrom": "2026-12-01T00:00:00Z",
      "requiredAlgorithms": ["ed25519"],
      "allowedAlgorithms": ["ed25519", "ml-dsa-65"]
    }
  ],
  "timestamp": {
    "required": false,
    "trustedAuthorityCertificateSha256": null
  },
  "signature": {
    "algorithm": "ed25519",
    "keyId": "owner-policy-key",
    "value": "<base64>"
  }
}
```

- **`phases`.** Each phase says which algorithms a record must carry, and which it may carry, from a given date. A record is judged by the phase in force at its signing time (see 2.4). Moving from `single` to hybrid, or to ML-DSA-only, is adding a phase. Nothing else changes.
- **`requiredAlgorithms`.** Every listed algorithm must be present and must verify. A record that lacks one is rejected.
- **`allowedAlgorithms`.** Any other algorithm name in the record is rejected. Today's verifiers reject unknown names already; this keeps that rule with the policy.
- **`timestamp`.** Section 2.5.
- **`signature`.** The policy is signed over its canonical form, excluding the `signature` field.

### 2.2 What the verifier does

1. **Refuse to run without a policy.** No policy, or an unparseable one, is an error, not a default.
2. **Check the policy signature** with the owner's public key, which the verifier holds from its own config, not from the policy file.
3. **Check the policy version** is one the verifier supports. An unsupported version is an error.
4. **Judge each record** by the phase in force at its signing time. The record's `signatures` must include every `requiredAlgorithms` entry and no name outside `allowedAlgorithms`.
5. **Ignore any requirement the record states about itself.** The record has no field that changes what is required.

The `hybridRequiredFrom` option is removed. Its job moves into a phase's `validFrom`.

### 2.3 Where the policy lives

- **In the repository**, as `policy/verifier-policy.json`, so changes are reviewed and recorded.
- **Pinned by external verifiers.** The verifier takes the policy's public key, and optionally its SHA-256, from its own configuration. A third party never trusts a policy because it was handed to them with a record.
- **Changes need a decision record.** Each new phase is a row in the decision register, with an owner approval.

### 2.4 Which phase applies

The phase is chosen by the record's signing time, not by `createdAt`. Until the timestamp in section 2.5 exists, the signing time is not independently known, so the rule is the fail-safe one:

- A record with no independent timestamp is judged by the **latest** phase whose `validFrom` is in the past **at verification time**.

That means an old record can't be backdated into a weaker phase. The cost is serious: when a stricter phase starts, every older record that lacks the newer algorithm fails verification, even if it was valid when signed. Whether that is acceptable is open question 6 in section 7. The alternative, judging by the time each record was signed, needs the timestamp in section 2.5 first.

### 2.5 Timestamps

Each record gets a trusted timestamp token (RFC 3161, from a timestamp authority) at signing time. The token is a signature by the authority over the record's hash and the time.

- The policy pins the authority's certificate, by hash.
- When `timestamp.required` is `true`, a record without a valid token is rejected.
- The signing time is the token's time, not `createdAt`.

This is the only fix for backdating. Until it's in place, `timestamp.required` is `false`, and section 2.4 applies.

## 3. Phases in practice

| Phase | Starts           | Required               | Allowed                | Meaning                                                                      |
| ----- | ---------------- | ---------------------- | ---------------------- | ---------------------------------------------------------------------------- |
| 1     | Date of adoption | `ed25519`, `ml-dsa-65` | same                   | Hybrid from the first record (owner decision, D37, 11 December 2026)         |
| 2     | Owner decision   | `ed25519`, `ml-dsa-65` | same                   | Hybrid, when CRYPTO-D1 exit criteria are met                                 |
| 3     | Owner decision   | `ml-dsa-65`            | same                   | ML-DSA-only, per POST-QUANTUM-MODE decision 1, when KMS and G-121 are closed |

Phase 3 can't start before POST-QUANTUM-MODE section 6 is done, because an ML-DSA-only record can't be verified outside this repository until G-121 is closed.

## 4. Consequences

- **Default signing mode.** Changing the default becomes a phase change, not a code change. CRYPTO-D1 stays a decision, with the policy file as the place it's recorded.
- **Existing records.** Under phase 1 (hybrid, D37), a record must carry both `ed25519` and `ml-dsa-65`. A record with only one of them is rejected for records signed under phase 1. Existing single-signature records, including the classical-only production records recorded as CRYPTO-D1, are not covered by this decision. How they are judged is open question 2 in D37.
- **Server verifier.** `VerificationCrypto.verifySignature()` reads the same policy file. `HYBRID_SIGNATURE_REQUIRED` and `HYBRID_REQUIRED_FROM` stop being separate switches: the policy decides. Doctor checks that a valid policy is present.
- **Third-party verifiers.** They must be updated to read the policy. Until they are, they cannot enforce a phase, and the decision record must say so.

## 5. Tests required

These go into both TypeScript and Python test suites, with shared vectors so the two verifiers must agree.

1. A record with no policy is refused.
2. A policy with a bad signature is refused.
3. A policy with an unsupported version is refused.
4. A record missing a required algorithm is refused, in each phase.
5. A record with an algorithm outside `allowedAlgorithms` is refused.
6. A record with only `ed25519` is refused in a phase that requires `ml-dsa-65`.
7. A record backdated to an earlier phase is judged by the phase in force at verification time (section 2.4).
8. With `timestamp.required` true, a record without a token is refused.
9. The two verifiers give the same answer on every vector.
10. The record cannot change its own required set.

## 6. Migration

1. Write the policy file at phase 1, sign it with the owner key, and check it in.
2. Make both verifiers read it. Keep `hybridRequiredFrom` as an alias for one release, mapped to a phase, with a warning.
3. Update Doctor to check for the policy.
4. Remove the alias and the old options in a later release, once no caller uses them.

## 7. Open questions for the owner

Each question has a recommended answer. None is decided until the owner records it in a decision register row.

1. **Who holds the policy key?** Recommended: a dedicated offline key on a hardware token, held by the owner, with one named second custodian for recovery. It is separate from the record-signing keys, and never stored in the repository or in an environment variable.
2. **Which timestamp authority?** Recommended: a commercial RFC 3161 service with a long public track record. An internal authority would be trusted only by us, which weakens the evidence for anyone else. The policy pins the authority's certificate hash, and the pin is updated when the certificate rotates.
3. **Which phase is in force on adoption?** **Decided 2026-12-11 (D37):** phase 1 is hybrid from the first record, requiring both `ed25519` and `ml-dsa-65`.
4. **Is the policy signed before it is checked in?** Recommended: yes. CI verifies the policy signature, so an unsigned or altered file cannot merge.
5. **Who may change phases?** Recommended: only the owner, through a decision record and a policy version bump. Phases move forward only. A change that weakens a requirement needs its own recorded decision.
6. **Should older records fail when a stricter phase starts?** Recommended: no. A record should be judged by its signing time, which needs the timestamp in question 10. Until then, such a record is reported as "signed before phase N, no independent time," which is a result separate from "invalid." Evidence should not silently disappear at a phase change. This changes the verifier's result states, so it needs the owner's decision before phase 2 is proposed.

## 8. Not decided here

- The default signing mode (CRYPTO-D1).
- Whether phase 3 is needed at all, which depends on POST-QUANTUM-MODE.
- The choice of timestamp authority.
- The algorithms themselves. Changing them is a policy change, not a design change.
