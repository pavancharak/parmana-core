# Current gaps: what is open, and what it means for the pitch

**Source:** the open list in [VERIFICATION-GAPS.md](../internal/VERIFICATION-GAPS.md), "Open issues at a glance" (updated 2026-10-27), plus the gaps the same file records as opened on 2026-11-30 (G-163 to G-175). The register says everything not in those lists is closed, with its evidence in its own entry.

**Status of this document:** the statuses below are copied from the register's own entries, as they stood on the dates they record. They have not been re-verified one by one for this document. Before the meeting, open each gap's entry and confirm its status.

**Reading the list:** each gap is a limit on something the pitch might claim. The column "What it limits in the pitch" says which claim is affected.

---

## 1. Enforcement scope: what Parmana does not check

These limit the core claim that each action is checked before it runs.

| Gap   | What is open                                                                                                                                                                                              | What it limits in the pitch                                                 |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| G-129 | Agents, applications or people that call business systems directly are not checked or recorded. Option A is decided (RFC-0024). The check endpoint exists and is tested, but no business system calls it. | "Checks every action" is true only for actions that go through the gateway. |
| G-146 | No business system calls the inbound check, and no probe checks that a direct call is refused.                                                                                                            | Same as G-129. The bypass cannot yet be tested end to end.                  |
| G-128 | Connector credentials are readable by code on the same host.                                                                                                                                              | "The agent never receives credentials" does not cover code on the host.     |
| G-170 | The gateway and its key custody are the first single point of failure. A compromised gateway can release an action while the log stays consistent.                                                        | Any claim that the record is trustworthy has to name this.                  |
| G-130 | The connector's bearer path is open if `PARMANA_RELEASE_ONLY=false` is set. The default is closed. The deployed service must be confirmed.                                                                | A second route to the connector that skips release checks.                  |
| G-118 | The attestation key that authorises the in-process release path lives in the process that calls it.                                                                                                       | Same limit as G-128, for the release path.                                  |

## 2. Keys, signatures and verification

These limit the claim that anyone can verify a record independently.

| Gap   | What is open                                                                                                                                       | What it limits in the pitch                                                     |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| G-134 | The connector's production public key is not yet installed or pinned. A fingerprint must be confirmed through a second channel.                    | Verifiers have no pinned key to check against for the connector.                |
| G-161 | Private signing keys reach the server through environment variables, in production as well as Preview.                                             | Key custody is weaker than the design describes.                                |
| G-4   | Hybrid (Ed25519 and ML-DSA-65) signing covers Trust Records and receipts only. Refusal records, audit events and authorisations use one algorithm. | "Post-quantum" applies only to part of the record set.                          |
| G-119 | Hybrid signing is configured on a test project, not production. Production signs with Ed25519 only.                                                | Do not describe production signatures as post-quantum.                          |
| G-120 | A schema version 2 record can be downgraded by stripping its signatures. The cutover closes it for new records and is not yet set.                 | A verifier can be fooled about which record version it holds.                   |
| G-121 | The separately published verifier does not read schema version 3. Schema v3 stays off until it does.                                               | Independent verification of the newest format needs the verifier updated first. |
| G-163 | The policy v2 evidence log is hash-chained but not signed.                                                                                         | Someone with write access to storage can rewrite the log.                       |
| G-164 | Truncating the latest policy v2 evidence records is undetected. No head hash is published outside the database.                                    | Records can disappear from the end of the log without detection.                |
| G-165 | No single-record proof for policy v2 evidence. A decision cannot be verified offline from a signed root and its path.                              | An auditor must replay the whole chain to check one decision.                   |
| G-173 | Partners cannot check decisions without a distributed public key. No design yet covers how they get or rotate the key.                             | Independent verification is not yet available to partners.                      |
| G-82  | What an external endpoint answers is its claim, not proof that it acted.                                                                           | Evidence of an outside action is only as good as the outside system.            |

## 3. Business facts and approvals

These limit the claim that a refund is approved only when the business's own facts support it.

| Gap        | What is open                                                                                                                                                                                                         | What it limits in the pitch                            |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| G-51, G-76 | Facts an agent declares (for example `refundEligible`) are not checked against another system. A signed human approval is what authorises. A policy can name the system that owns a fact, but none is connected yet. | Refund eligibility is not independently confirmed.     |
| G-92       | Business validation: sources can be registered and their answers verified, but no real business system is connected. A source without a key is trusted on TLS alone.                                                 | Parmana proves a source said it, not that it is right. |
| G-172      | Signals are claims from registered sources. Wording in the brief and claims must say "attested by a registered source".                                                                                              | Do not write "verified facts" in the pitch.            |
| G-93       | Per-agent authority grants are opt-in per policy. No shipped policy opts in.                                                                                                                                         | No live example of a grant limiting an agent.          |
| G-50       | A policy change approver or approval issuer is not limited to particular policies or actions. Any provisioned approver can approve any.                                                                              | Approval authority is broader than the design intends. |
| G-135      | Approvals can be rubber-stamped under volume.                                                                                                                                                                        | A human approval is not proof of a careful review.     |
| G-166      | The checker's step-up key has no status or effective date. A compromised key keeps approving until removed.                                                                                                          | Key revocation for approvers is not built.             |
| G-167      | Nothing maps a registered step-up key to a named person. The key identifies the key, not the person.                                                                                                                 | "Named approver" is not yet proven.                    |
| G-169      | The named checker is not yet listed for any policy. No approval by the named checker has been recorded in production.                                                                                                | Do not claim a live two-person approval in production. |
| G-144      | Inbound approvals rest only on grant limits, not on facts the business confirms.                                                                                                                                     | Same concern as G-51 for the inbound path.             |

## 4. Operations and incidents

| Gap   | What is open                                                                                                                                                                                 | What it limits in the pitch                                                 |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| G-86  | All visitor data in the public sandbox was deleted around the retention job's first run. Cause not established.                                                                              | Ask the owner for the incident report before any investor sees the sandbox. |
| G-84  | An approved request took 24 to 32 seconds in production on 2026-10-01. Not measured since.                                                                                                   | No current latency figure.                                                  |
| G-122 | No operator kill switch, and no fresh check that a stop is in force. (The entry records later work; confirm before use.)                                                                     | Kill switch claims must match the entry's current status.                   |
| G-136 | The kill switch has no safe pause state.                                                                                                                                                     | Same as G-122.                                                              |
| G-138 | No alerting or export on approvals, refusals and kill switch trips.                                                                                                                          | Operators would not be told when a refusal happens.                         |
| G-139 | No export is designed for a six-hour incident reporting window.                                                                                                                              | Reporting to a regulator within a fixed window is not designed.             |
| G-152 | Log retention of 180 days is not defined or enforced.                                                                                                                                        | Retention is not a settled policy.                                          |
| G-9   | Execution Control and the secure connector each write an audit record for the same execution.                                                                                                | Audit records can disagree about one execution.                             |
| G-53  | When an action ran but neither its record nor its result could be saved, the outcome is established from the connector and recorded by hand.                                                 | Some outcomes are recorded manually.                                        |
| G-125 | A retry after a lost response cannot recover the outcome of a mutating call. Part 1 is applied and tested. Part 2 is built and tested, but a receiver must honour the header for it to work. | Retries can still duplicate a refund if the receiver ignores the header.    |
| G-159 | Three tests depend on the Node build's certificate store.                                                                                                                                    | Test results can vary by build.                                             |

## 5. AI-specific risks

| Gap   | What is open                                                                                                       | What it limits in the pitch                                    |
| ----- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| G-137 | No risk class is assigned to AI systems or their policies.                                                         | Compliance mapping is not done.                                |
| G-140 | Memory and reasoning are not recorded.                                                                             | The record shows what was decided, not why.                    |
| G-141 | Content the agent reads can carry instructions.                                                                    | Prompt injection is outside what the gateway sees.             |
| G-151 | No approved inventory of tool and MCP connections for agents.                                                      | The business cannot list which tools an agent may use.         |
| G-153 | No agent rollback, and no guard against automatic restart after an emergency stop.                                 | Recovery after a bad agent action is manual.                   |
| G-154 | No AI bill of materials or model-artifact integrity check.                                                         | The model behind a decision cannot be verified.                |
| G-155 | No review-and-challenge flow for AI decisions.                                                                     | No formal way for a customer to contest a decision.            |
| G-156 | The manifest's read or write label is not enforced, so a capability marked "read" can send a write.                | The read/write label cannot be relied on.                      |
| G-147 | A policy decision has no insufficient-evidence outcome: missing signals evaluate as false. Partly closed by G-157. | Missing facts can produce a wrong verdict.                     |
| G-148 | Decisions do not name the comparison method or version behind the verdict.                                         | Replaying a decision may give a different verdict (see G-160). |
| G-160 | Decisions recorded at method version "1" can replay to a different verdict.                                        | Old records may not reproduce their verdict.                   |

## 6. Partners, scale and design

| Gap   | What is open                                                                                                                                          | What it limits in the pitch                                             |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| G-174 | Interoperability is per partner. No shared decision format, verifier library or steward.                                                              | Each partner integration is custom work.                                |
| G-175 | Checker and partner identities live in configuration, not decentralised identifiers. A DID-based design has not been built.                           | Identity design is an option only.                                      |
| G-171 | Personal data in evidence records conflicts with erasure. Records are append-only, and it is unchecked whether production records hold personal data. | A data-protection question is open for any customer with personal data. |
| G-65  | A refused request is not held for review in the server. An approver learns of it through an optional webhook or by query.                             | Refusals are not queued for human review.                               |
| G-66  | Binding an action to a different policy name, or adding a built-in capability, still needs a deploy.                                                  | New capabilities are not self-service.                                  |
| G-94  | Execution (RFC-0023 phase 4): an external endpoint must itself check signed conditions. Built-in connectors get only the gateway re-check.            | Execution safety relies on the connector for external endpoints.        |

---

## What to say in the room

- Say "checked before it runs, for actions that go through the gateway." Do not say "every agent action."
- Say "attested by a registered source." Do not say "verified fact."
- Say "signed with Ed25519 in production." Do not say "post-quantum in production."
- Say that no independent security audit has been done (section 5 of the pitch).
- Say that the sandbox data deletion (G-86) is under review, and give the date of the incident report once it exists.

## Gaps not in the register's open list

The register lists some gaps as closed that appear later in the file with open or partly closed status (for example G-111, G-125 and G-134 are recorded with later updates). Open entries not named above may exist in the register's own sections. Check the register before you claim a gap is closed.
