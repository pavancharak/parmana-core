# Design note: long-term vision for the Parmana verifier

Status: direction, not a description of current behaviour. Companion to DESIGN-VERIFIER-LIMITS.md, which covers the three near-term limits. Nothing here is implemented.

## 1. Purpose

A verifier is the check a receiving institution runs before it acts on a Parmana decision. It should answer one question with evidence: was this decision signed by a key I trust, is it unexpired and unaltered, and has it not been spent here? It should answer without calling Parmana, and it should be simple enough that an auditor can read it.

## 2. What the verifier is, and is not

**It is:**

- a set of checks on a signed envelope and a signed record;
- independent of the system that issued the decision;
- able to run offline, with only the trust roots it has been given;
- explicit about each check it passed or failed.

**It is not:**

- a policy engine. Re-evaluating a decision is replay, which belongs to Parmana's replay path;
- a source of trust. The institution chooses the trust roots, and the verifier applies them;
- a store of personal data. The envelope carries only the fields a verifier needs;
- a second authority. If it starts deciding what is allowed, it duplicates the gateway and weakens the audit trail's independence.

## 3. Components today and their direction

| Component                                                  | Today                                                    | Direction                                         |
| ---------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------- |
| `@parmana/envelope-verifier` (this repo)                   | TypeScript; signature, expiry, TTL bound, nonce          | Reference implementation of the specification     |
| `@parmana/verifier` and `parmana-verifier` (separate repo) | Offline record check, command-line tool                  | Conformance-tested against the same specification |
| `offline_verifier.py` (Python SDK)                         | Offline record check; verifies TypeScript-signed records | Conformance-tested against the same specification |

The three implementations are maintained separately and only partly tested against one another. That is the main thing to change.

## 4. Principles

1. **One specification, many implementations.** The envelope format, the record format, and each check are written down once. Every implementation must pass the same conformance vectors, including both valid and deliberately broken inputs.
2. **Offline first.** A verifier with the trust roots and the envelope must reach a result without network access. Anything that needs the network is an optional extra and is reported as such.
3. **Trust roots are explicit and rotatable.** A signed key list, signed by an offline root, names each active key with its validity period and any revocations. A verifier pins the root and refuses keys outside the list.
4. **Each result is reproducible.** Given the envelope, the record, and the trust roots, any verifier produces the same result, and the result lists each check with its outcome. An auditor can rerun it.
5. **Minimal disclosure.** Envelopes and records carry only what a verifier needs. Personal data stays out of the signed payload, or is referenced by hash.
6. **Single use is stated, and scaled to risk.** High-value actions confirm first use with the gateway. Lower-value actions keep the local check. Each partner states which applies.

## 5. Milestones

1. **Specification and conformance vectors.** Write down the envelope and record formats and each check. Build a shared set of valid and invalid vectors. Run all three implementations against them. This needs no new infrastructure.
2. **Signed key list.** Publish a root-signed key list with validity periods and revocations. Verifiers pin the root. This closes the key-distribution gap (G-173) for the trust-root side.
3. **Envelope version 2.** Add the approval reference (see DESIGN-VERIFIER-LIMITS.md, section 3.3). Verifiers accept version 2 before the API emits it.
4. **Gateway confirmation for high-value actions.** Refund and payment flows confirm first use with the gateway. Local checks remain for other actions.
5. **Open stewardship.** Publish the specification and the key list under a neutral steward, so institutions can run verifiers without depending on one operator. This follows the open-rails pattern from the talks.

Milestone 1 comes first. Everything after it depends on the three implementations agreeing.

## 6. What could go wrong

- **A second authority.** A verifier that encodes business rules will drift from the gateway. Keep it to cryptographic and temporal checks, plus the approval reference.
- **One key list controlled by one party.** If the steward is also the only operator, the verifier is only as independent as that operator. The steward role needs its own governance.
- **Divergent implementations.** Without conformance vectors, the three verifiers will disagree on edge cases, and an auditor cannot tell which one is right. This is the most likely failure, and it is cheap to prevent.
- **Offline staleness.** A verifier that never refreshes its key list will accept a revoked key. Refresh needs a stated maximum age, after which the verifier refuses.

## 7. Open decisions

1. Who holds the offline root key for the signed key list, and how it is rotated.
2. Who the steward is for the specification and the key list, and how it is governed.
3. The maximum age of a key list before a verifier refuses to use it.
4. Which actions count as high value for gateway confirmation.

## 8. Links

- DESIGN-VERIFIER-LIMITS.md: the three near-term limits, with options.
- G-173 (key distribution), G-166 (checker key status), G-167 (key to person), G-174 (shared format), G-175 (identifiers).
