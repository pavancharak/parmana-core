# Cryptographic agility plan for Parmana evidence

Status: proposal for engineering review. Not yet checked against the code. Scope: signed delegations, policy decisions and execution records.

## Context

The joint statement from ONCD, NSA and CISA (December 2, 2026) says that recent frontier-model advances have implications for some cryptography in use, and that the government's current assessment is that they do not present an immediate, widespread threat. It does not name algorithms. The case for agility rests on the general call to upgrade infrastructure, and on the fact that Parmana's evidence must stay verifiable for years.

## Principles

- Every signed record names its algorithm and format version.
- Verification never depends on a single hard-coded algorithm.
- Retiring an algorithm for new signatures does not invalidate records it already signed.
- Changing algorithms is a configuration and policy change, not a change to the evidence format.

## Plan

| Step                       | What it involves                                                                                                            | Exit check                                                                   |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1. Inventory               | List every use of cryptography: signing, hashing, key exchange, key storage, and the libraries that provide them.           | A reviewed list in the repository, with an owner for each entry.             |
| 2. Version artifacts       | Add algorithm identifier and format version to each signed record.                                                          | Old and new records both carry the identifiers; a verifier can read them.    |
| 3. Abstract primitives     | Put signing and hashing behind interfaces that callers use, so an algorithm can be added or retired in one place.           | No caller imports an algorithm library directly.                             |
| 4. Hybrid signing          | Where standards and the verifier ecosystem allow, sign with a classical and a post-quantum algorithm during the transition. | A record verifies under either algorithm; policy controls which is required. |
| 5. Historical verification | Keep verifying existing records after an algorithm is deprecated for new signatures.                                        | A test suite of archived records passes after each algorithm change.         |
| 6. Standards tracking      | Confirm current NIST post-quantum guidance (FIPS 203, 204, 205, published 2024) and any updates before choosing algorithms. | A dated decision record names the algorithms chosen and why.                 |

## Open questions

- Which signing algorithms do downstream verifiers and partner banks support today?
- How long must execution records remain verifiable under the customers' retention rules?
- Who owns the decision to deprecate an algorithm, and on what timeline?

## Scope note

This plan is a migration path, not a response to a named vulnerability. The statement does not identify affected algorithms, and nothing here should be presented as doing so.
