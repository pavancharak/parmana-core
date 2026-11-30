# Learnings: Winter School on Decentralised Trust 2026 and the Parmana governance work

Date: 2026-11-30
Sources: slides photographed during the sessions (not transcripts, so speaker wording is paraphrased), and the parmana-core code and tests read during this work.

Status key: VERIFIED (I read it in code or ran it), SLIDE (from a talk, not verified against Parmana), UNVERIFIED (a claim not yet checked).

---

## Part 1: Talk notes and what they mean for Parmana

### 1.1 Byzantine generals (Lamport, Shostak, Pease, ACM TOPLAS 1982)

- **What it says:** Divisions must agree on a common plan using only messengers, and some generals may be traitors trying to stop the loyal ones agreeing.
- **Day 2 follow-up:** Crash and Byzantine fault tolerance, Prof. D. Janakiram.
- **For Parmana:** The approval path has the same shape. An approver who is compromised can try to block or forge agreement. Parmana already requires a signed approval per action and a separate checker per policy change. The open question is whether a single-operator evidence log needs any agreement protocol at all (see 1.8).
- **SLIDE.**

### 1.2 From bound book to hash chain (John Augustine)

- **What it says:** Each block stores the hash of the previous one, so changing an old entry breaks every later link. A Merkle root summarises the entries in a block.
- **For Parmana:** Parmana's evidence log is already a hash chain (`packages/policy/src/v2/evidence.ts`). A hash chain detects an edit that is not recomputed, but it does not detect a full rewrite or truncation, because anyone with write access can recompute the hashes. See 2.1 and 2.2.
- **SLIDE, and VERIFIED for Parmana's chain.**

### 1.3 Why miners play fair (John Augustine)

- **What it says:** A transaction's fee is inputs minus outputs and must be at least zero. Proof of work makes forgery costly. Honest miners are paid in fees and newly minted coins.
- **For Parmana:** A single-operator log has no competing miners and no economic incentive. Its protection must come from signed checkpoints and external witnesses instead.
- **SLIDE.**

### 1.4 Two rules every node enforces (John Augustine)

- **What it says:** Drop invalid blocks. Follow the longest chain, and abandon shorter forks.
- **For Parmana:** Forks are not the main risk for a single operator. The risk is a split view: showing different histories to different verifiers. Witnesses must check that each new checkpoint is consistent with the last one they saw.
- **SLIDE.**

### 1.5 Drawbacks of Bitcoin (John Augustine)

- **What it says:** About 7 transactions per second, about an hour to finality (6 blocks), high energy use, and little programmability.
- **For Parmana:** A signed checkpoint log avoids these costs because it does not need consensus. The cost moves to the checkpoint interval: it sets how long a rewrite or split view can go unnoticed.
- **SLIDE.**

### 1.6 A computer is a state machine (John Augustine)

- **What it says:** A system is states plus transitions driven by inputs. A ledger that records every transition gives a computer that everyone shares and no one controls.
- **For Parmana:** Parmana's log records transitions, but one operator controls it. The signed, externally witnessed checkpoints are how it approaches "shared and not controlled" without a public network.
- **SLIDE.**

### 1.7 Ethereum in a nutshell (John Augustine)

- **What it says:** Builds on Bitcoin's ideas, adds programmability (smart contracts, distributed apps), open code, and composable contracts.
- **For Parmana:** Parmana's policies are declarative, versioned rules, and each approved version is recorded with its content hash (`contentHashAfter`). That gives clear, auditable rules without arbitrary code on a shared chain. It is a good answer to "why not a blockchain?"
- **SLIDE.**

### 1.8 The Ethereum Virtual Machine (John Augustine)

- **What it says:** A distributed virtual machine. Every node runs it and gets the same result. Programs are smart contracts that live on the ledger. It is Turing complete, metered by gas. Storage is kept in a Merkle Patricia trie.
- **For Parmana:** Determinism is the shared idea. Parmana's replay route re-runs a recorded decision from its evidence record and reports any difference (`packages/policy/src/v2/evidence.ts`). Parmana's policies are deliberately not Turing complete: declarative rules are easier to audit than arbitrary code, so gas metering is not needed.
- **SLIDE, and VERIFIED for Parmana's replay.**

### 1.9 Conclusion: Bitcoin and Ethereum (John Augustine)

- **Bitcoin:** first-mover advantage, digital scarcity, no single keeper.
- **Ethereum:** powerful second mover, programmable trust through smart contracts, large ecosystem of dApps and DeFi.
- **Still hard for both:** transaction fees and throughput.
- **For Parmana:** "No single keeper" is the property Parmana does not have today, because one operator holds the evidence log. That is why the external witness and checkpoint design is needed. The "still hard" items match the drawbacks in 1.5, and they are reasons not to put Parmana's audit log on a public chain.
- **SLIDE.**

### 1.10 What we saw: summary of the session (John Augustine)

- **Balance, not extremes:** centralisation and decentralisation are a seesaw.
- **Decentralisation is hard:** a third or more Byzantine participants can break agreement.
- **Jointly operated ledgers:** the backbone of decentralised trust; Bitcoin let anyone co-keep one.
- **Programmable trust:** Ethereum turned the shared ledger into a shared computer.
- **For Parmana:** A single operator is at the centralised extreme. External witnesses move toward the balance the slide describes, but only if the witnesses are independent of one another, not several copies run by one party. If the witness set is used for agreement, fewer than a third of its members may be faulty or dishonest. This sets the minimum size of the witness set.
- **SLIDE.**

### 1.11 When is a blockchain warranted? (John Augustine)

- **What it says:** Warranted when multiple parties must collaborate and share a record or workflow, don't trust each other, and no one is accepted as keeper, yet still need tamper-evidence, audit, and agreed rules.
- **For Parmana:** A single company running its own authority log does not meet the "no one accepted as keeper" condition, so signed, witnessed checkpoints should be enough. The inbound partner scenario (examples 05 to 07) does. If a partner won't accept the operator as keeper, a shared witness or ledger becomes warranted. The design question is which parties must trust the log, and whether each would accept the operator as keeper.
- **SLIDE.**

### 1.12 Good fit, poor fit (John Augustine)

- **Good fit:** many parties with no common trusted operator; a shared tamper-evident record; audit trails and provenance; rules that should run as code.
- **Poor fit:** a trusted authority already works; high-volume private data; personal data that must be erasable; facts about the physical world.
- **For Parmana:**
  - **Personal data that must be erasable.** The evidence log is append-only and hash-chained, so records cannot be edited without breaking the chain. If a decision record holds personal data (for example a payer's identifier), an erasure right conflicts with the design. Options: keep personal data out of the log and store only a hash or pseudonymous reference, with the personal data held separately so it can be deleted. Action: check what the current records contain (not yet checked).
  - **Facts about the physical world.** Signals such as "payment approved" (example 04) are claims from a signed source. The log proves what the source claimed, not that the claim is true. Parmana should say so plainly.
  - **A trusted authority already works.** For a single company with an internal audit function, a signed, witnessed log may be enough without a shared ledger.
  - **Good fit** matches the partner scenario in examples 05 to 07.
- **SLIDE.**

### 1.13 The oracle problem (John Augustine)

- **What it says:** A ledger records faithfully whatever it is told, so garbage in becomes immutable garbage out. Trust in real-world facts (did the shipment arrive, is the land yours, was the degree earned) needs an accountable issuer who attests to them.
- **For Parmana:** Parmana's business signals (example 04, "payment approved") are claims from registered sources. Sources are registered through the maker-checker process (`packages/api/src/routes/business-signal-sources.ts`), and each signed claim names its source. The log proves that the registered source made the claim. It does not prove the claim is true. Documentation should describe a signal as "a claim attested by a registered source," not as a verified fact. The design relies on the source's registration and accountability.
- **SLIDE, and VERIFIED for the source registration path.**

### 1.14 Summary of the talks for Parmana's design

1. A single operator does not need consensus. It needs a signed head, witnesses, and a published checkpoint.
2. Checkpoint interval is a design decision with a stated exposure window.
3. Every approval should name the key that signed it, and that key should map to a person.

---

## Part 2: What we learned from the engineering work

### 2.1 The evidence log is tamper-evident only against naive edits (VERIFIED)

- `EvidenceLog.verifyChain` checks that each record's hash matches its contents and links to the previous hash (`packages/policy/src/v2/evidence.ts`).
- Nothing signs the records or the head. Someone with write access can edit a record and recompute every later hash, and the chain still verifies.
- **Lesson:** a hash chain proves internal consistency, not that the log is the original.

### 2.2 Truncation goes undetected without an external head (VERIFIED)

- Deleting the latest records leaves a valid, shorter chain.
- **Lesson:** a head hash must be published somewhere the operator cannot change.

### 2.3 Single-record proofs need the whole log (VERIFIED)

- `verifyChain` walks every record from genesis. There is no inclusion proof for one decision.
- **Lesson:** a Merkle tree or periodic checkpoints would let one decision be verified offline with the signed root.

### 2.4 Caller-ID checks are not person checks (VERIFIED)

- The maker-checker check compares caller IDs, so it refuses an approval when the proposer and approver are the same caller (`packages/api/src/routes/pending-policy-changes.ts`, and the same pattern in the other governance routes).
- It cannot tell whether two credentials belong to two people. The threat model says so (`THREAT-MODEL.md`, T11 and A7).
- **Lesson:** code can enforce that two identities differ. Only process and registration can show that two people hold them.

### 2.5 A verified step-up signature does not prove which key label was used (VERIFIED)

- The verifier resolves the checker's public key from the caller's registry entry, not from the envelope. The envelope's `keyId` is a label the client sets (`policy-change-step-up-authorization.ts`).
- **Lesson:** do not record a client-supplied label as evidence of identity. Derive the record's key identifier from the registered key on the server.

### 2.6 Approver key binding (VERIFIED in code, partly tested)

- The approval record now stores `approverKeyId`, included in the signed payload (`PolicyChangeCrypto.canonicalRecord`).
- Follow-up: the stored value is a SHA-256 fingerprint of the checker's registered step-up public key (SPKI DER), computed on the server (`governanceGuards.ts`).
- Tests: 9 existing unit tests passed on Windows with Node 24 (`PolicyChangeApprovalService`, `policy-change-crypto`). A new test (`PolicyChangeApproverKeyId.test.ts`) covers the signature property. It has not been run yet.
- **Lesson:** a new signed field must be added to the canonical payload, or it is not covered by the signature.

### 2.7 Test environment (VERIFIED)

- The approval-record tests need Node 24. Node 22 fails in the ML-DSA setup (`vitest.setup.ts`).
- The repo's pre-commit hook also requires Node 24, so commits from a Node 22 sandbox are blocked.
- Tests import built packages from `dist/`, so run `npm run build:packages` before testing. A stale build is detected by `check-dist-fresh`.
- **Lesson:** match the Node version in `.nvmrc` on every machine that commits.

### 2.8 Repository hygiene (VERIFIED)

- Two untracked files exist on the Windows machine and are not part of the change: `infra/parmana-prod-signing/restore.tfplan` and `vercel-signer-trust.json`. They are not committed. Check what they are before any commit.
- The `internal/` files in `parmana-docs` are synced from `parmana-core`. Do not edit them in `parmana-docs`. Change them in `parmana-core` and re-sync.
- **Lesson:** keep sensitive infrastructure files out of commits, and edit synced docs at their source.

### 2.9 Documentation accuracy (VERIFIED)

- The brief's item 6 said the code had maker and checker held by one person. The accurate statement: the code enforces separation by caller ID, and the gap is that production credentials are held by one person.
- The README's "signed, offline-verifiable records" claim is not verified for the evidence log, which is not signed.
- **Lesson:** state what is enforced in code and what is true in deployment as two separate claims.

---

## Part 3: Decisions taken

| Decision                                                                    | Who   | Status                |
| --------------------------------------------------------------------------- | ----- | --------------------- |
| Maker is `pavancharak`                                                      | Owner | Recorded              |
| Checker is `mamta-checker` (named person)                                   | Owner | Recorded              |
| Mamta has her own step-up key                                               | Owner | Confirmed             |
| Approval record stores a server-derived fingerprint, not the client `keyId` | Owner | Implemented           |
| Policy name(s) for mamta's checker scope                                    | Owner | Open                  |
| Checkpoint interval and external witness                                    | Owner | Open                  |
| How key IDs map to people (registry)                                        | Owner | Proposed, not decided |

---

## Part 4: Open items, in order

1. Owner names the policy or policies for mamta's `POLICY_CHANGE_CHECKERS` scope.
2. Run the signed-payload and fingerprint tests on Node 24, then commit and push on `claude/amazing-pascal-twx2wc`.
3. Add an integration test that checks the fingerprint through the approve route.
4. Owner decides checkpoint interval and external witness, then engineering plans signed checkpoints (Merkle root, record count, time, key ID).
5. Verify whether the README's signing claim holds outside `evidence.ts`.
6. Owner reviews the two untracked infra files before any commit that could include them.
7. Owner decides whether the Q&A question and the LinkedIn post should go out, and whether the connection request to "John" should be withdrawn.

---

## Part 5: Sources

- Talks: John Augustine (hash chains, miners, nodes, drawbacks, state machine, Ethereum); Prof. D. Janakiram (Day 2 fault tolerance, referenced on the Byzantine slide). Slides only; content paraphrased.
- Code: `packages/policy/src/v2/evidence.ts`, `packages/api/src/auth/governanceGuards.ts`, `packages/api/src/auth/PolicyChangeStepUpVerifier.ts`, `packages/api/src/routes/pending-policy-changes.ts`, `packages/crypto/src/PolicyChangeCrypto.ts`, `packages/shared/src/domain/policy-change-approval-record.ts`.
- Docs: `THREAT-MODEL.md`, `SECURITY.md`, `docs/internal/MASTER_DOCUMENT.md` (in parmana-core), `parmana-docs/opportunity-brief/parmana-opportunity-brief.md`.
