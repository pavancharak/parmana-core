# Parmana: investor pitch

**Status:** version 2, for the owner to review. Not for sharing until the items marked **[OWNER]** are completed.
**Source:** every factual claim below comes from this repository, except where marked as coming from the opportunity brief in `parmana-docs`. Where it is linked, the link is the evidence.
**Companion files:** [company.md](../../company.md) (the company's own limits and open items), [PITCH_EVIDENCE.md](../PITCH_EVIDENCE.md) (which recorded test results can be checked from this clone).

---

## 1. The problem

Businesses say AI agents are capable of business tasks such as issuing refunds, paying vendors, changing records and changing infrastructure. Yet many are not yet delegating those tasks to agents. The obstacle is not capability. It is authority: a business cannot yet show that an agent's actions stayed within what it allowed. Two questions stand between capable agents and production:

- **Is this action within what we delegated?** A rule written in a prompt ("only refund up to 500") is not a control. The agent, or text injected into it, can ignore it. Access controls answer who can reach a system. They do not answer whether this action, for this amount, is within the authority the institution gave.
- **Can we prove what happened?** Logs written by the system that acted are a claim, not evidence. ([README](../../README.md))

## 2. What Parmana does

Parmana is an institutional authority layer for AI agents. It checks every action that goes through its gateway against the institution's written policy before it runs. It refuses anything outside that policy, and records each decision in a signed form that anyone can verify offline, with a public key they choose to trust.

1. **Declared.** The institution writes its authority as versioned rules: what each action may do, up to what amount, and when a named person must approve it.
2. **Authorized.** Each proposed action is checked against those rules. If no rule matches, it is refused. A rule that needs a person waits for a signed approval for that exact action, usable once.
3. **Executed.** Only permitted actions pass the enforcement boundary. On supported paths, the gateway holds the connector credentials, so the agent never receives them.
4. **Proven.** A signed record of the decision. Anyone can verify it offline with a public key they choose to trust.

Parmana does not decide what an agent should do. It decides whether the agent was allowed to do it, and records that decision.

**Worked example:** the shipped refund policy refuses a non-refundable payment, releases a refund only with a signed manager approval for that exact amount, and rejects everything else. ([policy](../../policies/release-with-approval/1.0.0/policy.json), [end-to-end tutorial](../../examples/tutorials/60-end-to-end-enterprise-execution/run.ts))

**The value.** Businesses say agents are capable of tasks such as issuing refunds, but do not hand them over, because nothing reliably stops an agent from acting outside policy and nothing proves afterwards that it did not. With Parmana, each action that goes through the gateway is checked against written policy before it runs, and the business holds a signed record of every decision that anyone can verify independently. Actions taken outside the gateway are not covered (section 7).

## 3. Why now and why this shape

- Agents act through APIs, so authority can be checked at the boundary, without changing the model.
- The design separates **pre-execution control** (the rules and approvals) from **post-execution evidence** (the signed record). The reasoning is in [The Authority Gap](../../authority-gap.md).
- Parmana is not an AI model, an agent, an identity system, or a content filter. It sits after identity and access management, and alongside AI governance. ([How Parmana compares](../site/how-parmana-compares.mdx))

## 4. Technology

| Part         | What it is                                                                            | Where                                                                   |
| ------------ | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Policy       | Deterministic, ordered rules; first match wins; fail closed                           | `packages/policy`                                                       |
| Enforcement  | Releases an approved action once; keeps credentials in the gateway on supported paths | `packages/execution-gateway`, `packages/execution-control`              |
| Signing      | Ed25519 by default; ML-DSA-65 (post-quantum) in the Node packages                     | `packages/crypto`                                                       |
| Approvals    | Verifies signed, single-use approvals from trusted approvers                          | `packages/approval`                                                     |
| Verification | Offline verifier for records                                                          | `packages/envelope-verifier`; standalone verifier in its own repository |
| Governance   | Two-person rule for changes to policies, approvers and connectors                     | `governance/`                                                           |
| Interfaces   | HTTP API (OpenAPI 3), TypeScript and Python SDKs, CLI                                 | `openapi/`, `typescript/`, `python/`, `packages/cli`                    |
| Storage      | Append-only; in memory or PostgreSQL                                                  | `packages/storage`, `supabase/`                                         |

Runtime: TypeScript on Node.js 24. Licence: Apache 2.0.

## 5. Evidence, and how to check it

- **Stated tests:** Vitest suites, fuzz tests, Stryker mutation testing, and an evaluation suite of 16 attack scenarios (`tests/`, `evaluations/`).
- **Recorded runs:** the assurance log lists each run with its command, commit and result. Its open items are kept in the log. ([ASSURANCE_RESULTS.md](../ASSURANCE_RESULTS.md))
- **What can be checked from this repository:** [PITCH_EVIDENCE.md](../PITCH_EVIDENCE.md) lists the 27 AI-run entries. Eight name commits that the clone holds. Fourteen name commits that could not be found here, so their results cannot be checked from this clone. Investors should be shown that split, not a single score.
- **Internal reviews:** four internal passes are recorded in `docs/dev/STATUS-AND-EVIDENCE.md`. **There has been no independent security audit. [OWNER] State whether one is commissioned or planned.**

## 6. Stage

- **Prototype.** The internal assessment is Technology Readiness Level 6 (prototype demonstrated in a relevant environment).
- **Not claimed:** sustained volume, high availability, multi-tenant production operation.
- **Production approval:** one policy, `customer-refund` version 1.1.0, was approved in production on 2026-09-27. The refund connector was a mock service at the time of the local end-to-end run on 2026-09-20. **[OWNER] Confirm whether any real refund system is reached. The repository does not show it. Do not state production traffic until confirmed.**
- **Payments connector (from the opportunity brief, `parmana-docs`):** the Razorpay refund connector passed 4 of 4 checks in test mode on 29 October 2026. **[OWNER] Confirm this result is current and that it was run through the deployed connector service.**

## 7. Limits (state these before investors ask)

- Parmana checks only actions that leave through its gateway (gap G-129). An agent that calls a system directly is not checked. The planned fix, RFC-0024, is not built.
- Code on the same host that can read the server's environment can read connector credentials (gap G-128).
- It limits what an agent does, not what it says.
- The kill switch stops new execution. It does not recall actions already released.
- The verifier shows that a record matches a key. It does not prove the key belongs to Parmana.
- Governance separation: maker and checker are enforced in code, but the current production deployment has one person holding both roles (threat model T11, A7). There is also one approver key trusted in production (T3). Both are being addressed before production scale-up. (Source: [THREAT-MODEL.md](../../THREAT-MODEL.md); the opportunity brief in `parmana-docs`.)
- The full numbered claims and gaps are in [docs/internal/CLAIMS.md](../internal/CLAIMS.md) and [VERIFICATION-GAPS.md](../internal/VERIFICATION-GAPS.md).

## 8. What it will enable

Each item below is labelled by its status in the repository. Nothing here is in production unless it says so.

- **Checking agents that call business systems directly.** Today Parmana checks only actions that leave through its gateway (section 7). The decided design (RFC-0024) is that an inbound agent must not reach a business system without Parmana's check. The check endpoint exists and is tested. **Status: planned.** No business system calls it yet, and the no-bypass probe is not built. ([RFC-0024](../internal/rfcs/RFC-0024-Inbound-Agent-Authorization.md), [OVERVIEW](../dev/OVERVIEW.md))
- **Records that name the policy version.** A record will show which policy name and version made each decision, so an auditor can read the record without the policy file. **Status: planned** (gap G-143). ([REMAINING-WORK](../internal/REMAINING-WORK.md))
- **Version 2 signed authorizations, including post-quantum signatures.** The signing path accepts version 2 authorizations and ML-DSA-65 signing behind a flag. **Status: in progress, not the default.** ([REMAINING-WORK](../internal/REMAINING-WORK.md))
- **Schema v3 records.** The SDKs can verify schema v3. The server still issues schema v2. Turning v3 on is a separate rollout. **Status: SDK verification done; server rollout planned.** ([schema v3](../developer-portal/security/schema-v3.md))

The status lines come from the repository's notes, which are dated. Confirm each one before the meeting.

## 9. Market and customers

- **Target market:** organisations piloting AI agents that act in finance, ERP, CRM or infrastructure systems, with an approval or audit duty for those actions, and able to run a self-hosted service.
- **First segments (from the opportunity brief, `parmana-docs`):** payments and fintech (refunds, payouts, vendor payments); security operations teams that contain incidents; and industrial or warehouse operators, where Parmana governs the business action, not the machine's control loop. Market claims in the brief are not independently verified.
- **Buyers:** finance, operations or process owners (economic); CTO, platform or engineering leads (technical); internal audit, risk and compliance (evidence).
- **Paying customers:** **[OWNER] number, or "none".**
- **Design partners and pilots:** **[OWNER] anonymised count and stage only.**
- **Customers who left, and why:** **[OWNER] "none", or the reasons.** Do not omit.
- **Market size:** **[OWNER]** no market figure is in the repository, and this draft does not invent one.

## 10. Business model

**[OWNER]** Not in the repository. The licence is Apache 2.0 and the code is open source. State what is sold (hosting, support, the governance UI deployment, or another offer) and at what price.

## 11. Team

**[OWNER]** Founder and team background, roles and time commitment. Not in the repository.

## 12. The ask

**[OWNER]** Amount sought, instrument, use of funds, and milestones the money buys. Not in the repository.

## 13. Next steps before investor meetings

From the opportunity brief (`parmana-docs`), in order:

1. Pick 3 to 5 design partners from payments, BFSI security operations and IT services.
2. Run one signed release end to end through the deployed Razorpay connector service, and record the result.
3. Separate maker and checker for production, even with a small team.
4. Draft a short paper on verifiable limits for AI agents, once steps 1 and 2 are done.

## 14. What we will show in the room

1. The worked refund example, run live: `examples/tutorials/60-end-to-end-enterprise-execution/run.ts`.
2. One verified signed record, checked offline with the standalone verifier.
3. The evidence split in section 5, with the commits that can be checked and the ones that cannot.
4. The limits in section 7, shown before they are asked for.

---

_Version 2 is checked against the repository at commit `48153fe` on branch `ccr-c1954cab-6cmfxk`, and against the opportunity brief in `parmana-docs` (status as of 12 November 2026). No test was rerun for this draft. Figures come from `company.md`, `README.md`, `docs/ASSURANCE_RESULTS.md` and `docs/PITCH_EVIDENCE.md`._
