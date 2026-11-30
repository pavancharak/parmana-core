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

### 1.15 Further talk notes (John Augustine, later slides)

Each item is a slide, not verified for Parmana, unless marked.

- **Decentralised core, centralised edges.** Trust re-centralises at exchanges and custodians. For Parmana the edge is the gateway and its key custody, which is the first single point of failure to address. SLIDE.
- **What went wrong, in principle.** Volatility; trust moved, it didn't vanish; no recourse (irreversible transfers, lost keys); weak accountability; code is law; "trust in what?". Parmana's kill switch halts new execution but does not recall released actions, so it must not be described as recourse. SLIDE, and VERIFIED against the README.
- **What trust actually needs.** Who you are (identity), what you have earned (credentials), what is true in the world (facts attested by an accountable party), who answers when it goes wrong. A token gives none of these. Parmana's caller IDs prove possession, not identity, until registered to a person (item 1). SLIDE.
- **Why it works: the DPI pattern.** Standardise a national bottleneck (identity, payments, documents, consented data); build open, interoperable rails, stewarded centrally and specified openly; let the ecosystem compete on top. Parmana should be the layer on top of standard identity, not its own identity system. SLIDE.
- **Already moving toward minimal proofs.** Share only the needed fields; signed data verified offline; verifiers don't store the number. Parmana's inbound decision (example 05) already returns only the needed fields. The evidence log does not yet do this. SLIDE, and VERIFIED for example 05.
- **The next bottleneck: repeated proof.** Costs: citizen effort, institutional cost (each verifier rebuilds verification), fraud, privacy. Parmana's offline signature check and nonce rejection address the cost and fraud parts (examples 04 and 05). SLIDE, and VERIFIED for examples 04 and 05.
- **Trust silos are multiplying.** Each sector has its own ledger, wallet and rules, and the person routes data between them. A Parmana instance per institution would become one more silo unless the format and verifier are shared. SLIDE.
- **Trust is like currency.** Money is accepted everywhere; trust today is one per app. A Parmana decision is accepted only by partners holding the matching key. SLIDE.
- **From N × M to N + M.** Direct integrations grow as N × M; a shared layer reduces that to N + M. Examples 05 to 07 are per-partner integrations today. SLIDE.
- **Decentralised identifiers (DIDs).** A DID resolves to a document with public keys, service endpoints and an update authority; one identity can have many identifiers, so records cannot be joined across domains. Parmana's checker keys could sit in DID documents, with a separate identifier per governance context. Design option, not implemented. SLIDE.
- **Verifiable credentials (VCs).** Signed by the issuer, held by the subject, machine-verifiable, status checked (revoked, superseded, expired). Parmana has an `authorizationNotRevoked` check for grants but no equivalent for checker keys. Gap, see Part 6, G8. SLIDE, and VERIFIED for the grant check.
- **The trust triangle.** Issuer signs, holder keeps, verifier checks without calling the issuer. An agent that checks automatically is only as trustworthy as its trusted keys and status checks. Parmana's gateway must verify independently of the agent it serves. SLIDE, and consistent with the design rule that an agent must not verify its own authority.
- **Use case: GI tagging and provenance.** Many issuers certify one holder; issuers register keys with a shared registry (SETHU); verifiers check key and status. The limit: it verifies the credential, not the physical product. SLIDE.
- **Use case: property settlement.** Funds and title move together; the same triangle. Marked "illustrative, not yet deployed." Parmana's inbound refund flow has the same structure; describe Parmana's own flows as tested, not deployed, unless a partner has integrated them. SLIDE.
- **And many more.** Public services, money and business, mobility and trade, sustainability and culture. Banner: "Same triangle. Same rails. Build once, reuse." Caption: each institution building its own chain gives no shared governance value. SLIDE.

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

## Part 6: Gaps (consolidated)

Each gap has a status: OPEN (no work yet), PARTIAL (some work done), or DECISION (needs the owner).

| ID  | Gap                                                                                                                   | Status                                             | Source                      |
| --- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --------------------------- |
| G1  | Evidence log is hash-chained but not signed; a full rewrite goes undetected                                           | OPEN                                               | Part 2.1                    |
| G2  | Truncation of the latest records goes undetected; no published head                                                   | OPEN                                               | Part 2.2                    |
| G3  | No single-record inclusion proof; verification walks the whole log                                                    | OPEN                                               | Part 2.3                    |
| G4  | Maker and checker credentials held by one person in production (T11, A7)                                              | DECISION (names given: pavancharak, mamta-checker) | Part 2.4                    |
| G5  | Only one approver key trusted in production (T3)                                                                      | OPEN                                               | Brief item 7                |
| G6  | `POLICY_CHANGE_CHECKERS` not yet set for mamta-checker's policy scope                                                 | DECISION (policy name needed)                      | Part 3                      |
| G7  | Approver fingerprint change: unit test for signature and fingerprint not yet run or written as integration test       | PARTIAL                                            | Part 2.6                    |
| G8  | Checker key registry has no status (active, revoked, superseded) or effective date                                    | OPEN                                               | Part 1.15 (VCs)             |
| G9  | No mapping from key ID to named person (registry not built)                                                           | DECISION (registry or credential field)            | Part 3                      |
| G10 | Gateway and its key custody are the first single point of failure at the edge                                         | OPEN                                               | Part 1.15 (edges)           |
| G11 | Personal data in the evidence log conflicts with erasure; not yet checked what records contain                        | OPEN                                               | Part 1.12                   |
| G12 | Signals are claims from registered sources, not verified facts; docs must say so                                      | OPEN (wording)                                     | Part 1.13                   |
| G13 | Partners cannot check signatures without the right public key; distribution and trust root not designed               | OPEN                                               | Part 1.15 (repeated proof)  |
| G14 | Interoperability is per partner (N × M); no shared format, verifier, or steward                                       | OPEN                                               | Part 1.15 (N + M, silos)    |
| G15 | Identity is in API configuration, not in DIDs or any external registry                                                | DESIGN OPTION                                      | Part 1.15 (DIDs)            |
| G16 | Kill switch does not recall released actions; not recourse                                                            | OPEN (wording)                                     | Part 1.15 (what went wrong) |
| G17 | Signed-payload test and storage and Postgres tests not run on Windows                                                 | PARTIAL                                            | Part 2.6                    |
| G18 | Evidence log does not yet store the minimal fields replay needs, separate from personal data                          | OPEN                                               | Part 1.15 (minimal proofs)  |
| G19 | README's "signed, offline-verifiable records" claim not verified outside evidence.ts                                  | OPEN                                               | Part 2.1                    |
| G20 | No independent audit; no production traffic; connectors not run live; agents' own credentials not governed (RFC-0024) | OPEN                                               | Brief                       |
| G21 | Two untracked infra files on Windows whose contents are unknown                                                       | DECISION (owner review)                            | Part 2.8                    |
| G22 | Node 24 and a test database needed to commit and push; sandbox setup only                                             | PARTIAL (sandbox works)                            | Part 2.7                    |

## Part 7: Opportunities (consolidated)

Opportunities are hypotheses, not validated. Each needs a check before it is pursued.

| ID  | Opportunity                                                                                                                                                            | Basis                                                                 | Next check                                                          |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------- |
| O1  | Design review from Prof. Janakiram (fault model, witness set) and John Augustine (hash chains, checkpoints)                                                            | Day 2 session; talk content                                           | Send the short note (drafted earlier); owner decides who to contact |
| O2  | Joint paper on verifiable limits for AI agents, or a study of checkpoint intervals and split-view detection                                                            | Brief's DSCI-style paper idea; talk topics                            | Owner decides; needs G1 to G3 first                                 |
| O3  | Students or researchers as contributors (Merkle proofs, witness protocol, connectors)                                                                                  | Attendee profile                                                      | Publish a good-first-issue list once checkpoints are specified      |
| O4  | Credibility through the LinkedIn post and anonymous questions                                                                                                          | Drafts exist                                                          | Owner approves wording; post only after G4 is closed                |
| O5  | Shared decision format and verifier library, governed by one steward (N + M, "build once, reuse")                                                                      | DPI slide; N × M slide; "and many more"                               | Draft a one-page format spec; see G14                               |
| O6  | Parmana as the authority layer on top of standard identity and payment rails (DPI step 3)                                                                              | DPI slide; Indian rails (UPI, CBDC) mentioned in talk                 | Check which rails the partner integrations use                      |
| O7  | Vendor and receivables cases: procurement vendor credentials, MSME receivables financing, insurance claims                                                             | "And many more" slide; brief target market (payments, vendor finance) | Compare against the brief's payments opportunity (item 01)          |
| O8  | Privacy-preserving minimal decisions as a selling point                                                                                                                | Minimal-proofs slide; example 05 returns only needed fields           | Extend the same minimisation to the evidence log (G18)              |
| O9  | Deterministic replay as an audit selling point                                                                                                                         | EVM slide; `evidence.ts` replay route                                 | Test replay on a sample of records                                  |
| O10 | A clear answer to "why not a blockchain?": Parmana is a single-operator authority layer, and a shared ledger is warranted only where no operator is accepted as keeper | "When is a blockchain warranted" and "Good fit, poor fit" slides      | Use in partner conversations; add to the brief                      |
| O11 | Partner scenario (examples 05 to 07) as the first multi-party case, where the shared-keeper question applies                                                           | Blockchain-warranted slide                                            | Ask one partner whether they would accept Parmana as keeper         |

## Part 5: Sources

- Talks: John Augustine (hash chains, miners, nodes, drawbacks, state machine, Ethereum); Prof. D. Janakiram (Day 2 fault tolerance, referenced on the Byzantine slide). Slides only; content paraphrased.
- Code: `packages/policy/src/v2/evidence.ts`, `packages/api/src/auth/governanceGuards.ts`, `packages/api/src/auth/PolicyChangeStepUpVerifier.ts`, `packages/api/src/routes/pending-policy-changes.ts`, `packages/crypto/src/PolicyChangeCrypto.ts`, `packages/shared/src/domain/policy-change-approval-record.ts`.
- Docs: `THREAT-MODEL.md`, `SECURITY.md`, `docs/internal/MASTER_DOCUMENT.md` (in parmana-core), `parmana-docs/opportunity-brief/parmana-opportunity-brief.md`.
