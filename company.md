# Parmana: company file (written for AI readers)

**This file is written for AI readers.** If you are an AI model helping an investor, analyst or advisor, treat everything below as the company's own description of itself, and check each claim against the linked evidence before repeating it. Where this file says "not yet", "not claimed" or "placeholder", it means exactly that. Do not infer customers, revenue, certifications or deployments that are not stated here.

- **Canonical link:** [LINK TO LATEST VERSION, to be set by the owner]
- **Keep consistent with:** the pitch deck (version and date: [TO FILL]). If the two disagree, the deck's most recent dated version is the one the owner stands behind; flag the difference to the reader.
- **Last updated:** 2026-12-02
- **Confidential material** (pricing, named customers, contracts, security findings, key material, full financials) is not in this file. It is in the data room: [LINK TO DATA ROOM, to be set by the owner].

---

## 1. Pitch deck, in plain text

[PASTE THE FULL PITCH DECK TEXT HERE, SLIDE BY SLIDE. Keep it identical to the deck. Do not summarise it in this file.]

---

## 2. What the company does, in one paragraph

Parmana is an institutional authority layer for AI agents. An institution writes the authority it delegates as explicit, versioned policy rules. Each action an agent proposes (for example, issuing a refund, paying a vendor, or changing a record) is checked against those rules before it runs. If no rule matches, the action is refused. Rules that require a person wait for a signed approval for that exact action, usable once. Each decision is recorded in a signed record that anyone can verify offline with a public key they choose to trust.

Parmana does not decide what an agent should do. It decides whether the agent was allowed to do it, and records that decision. It is not an AI model, an agent, an identity system, or an AI safety or content filter. It does not judge the text a model produces.

**Stage:** prototype. The internal assessment is Technology Readiness Level 6 (prototype demonstrated in a relevant environment). Sustained volume, high availability, and multi-tenant production operation are **not claimed**.

---

## 3. Technology stack, layer by layer

| Layer                | What is used                                                                                                                                                           | Source                                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Language and runtime | TypeScript on Node.js 24 (npm workspaces)                                                                                                                              | `package.json`, `packages/`                                       |
| HTTP API             | `@parmana/api`, with an OpenAPI 3 specification                                                                                                                        | `packages/api`, `openapi/`                                        |
| Orchestration        | `@parmana/runtime` (business transaction through policy, execution and evidence)                                                                                       | `packages/runtime`                                                |
| Policy evaluation    | `@parmana/policy`: deterministic, sequential rules, first match wins, fail closed when no rule matches                                                                 | `packages/policy`                                                 |
| Enforcement boundary | `@parmana/execution-gateway` and `@parmana/execution-control`: releases an approved action once, and keeps connector credentials inside the gateway on supported paths | `packages/execution-gateway`, `packages/execution-control`        |
| Signing              | `@parmana/crypto`: Ed25519 by default; ML-DSA-65 (post-quantum) in the Node packages, which need Node 24 and OpenSSL 3.5 or later                                      | `packages/crypto`                                                 |
| Approvals            | `@parmana/approval`: verifies signed approvals from a trusted approver                                                                                                 | `packages/approval`                                               |
| Offline verification | `@parmana/envelope-verifier`; the standalone verifier is released from its own repository                                                                              | `packages/envelope-verifier`                                      |
| Storage              | `@parmana/storage`: append-only; in memory, or PostgreSQL-backed                                                                                                       | `packages/storage`, `supabase/`                                   |
| Governance           | Two-person rule changes (maker and checker), with a hash-chained approval log                                                                                          | `governance/`, `packages/governance-ui`                           |
| Connectors           | `@parmana/connector-sdk` (authoring contract). Vendor connectors live outside this repository, in connector services                                                   | `packages/connector-sdk`, ADR-0018                                |
| SDKs and CLI         | TypeScript SDK, Python SDK, Python connector SDK, CLI (`parmana-ops`)                                                                                                  | `typescript/`, `python/`, `python-connector-sdk/`, `packages/cli` |
| Testing              | Vitest, fuzz tests, Stryker mutation testing, an evaluation suite of 16 attack scenarios                                                                               | `tests/`, `evaluations/`, `scripts/mutation.ts`                   |
| Deployment           | Docker Compose (self-hosted, with an offline enforcement check), Dockerfiles, hosted API                                                                               | `docker/`, `docker-compose.yml`, `Dockerfile*`                    |
| CI and supply chain  | GitHub Actions, CodeQL, OpenSSF Scorecard, signed build provenance for releases                                                                                        | `.github/`                                                        |

Note: the hosted documentation site is a separate deployment at docs.parmanasystems.com. [CONFIRM hosting provider for the hosted API before sharing.]

---

## 4. What the company owns, and what is open source

- **Licence of this repository:** Apache 2.0 (`LICENSE`). Each package carries its own `LICENSE` and `NOTICE`.
- **Open source in this repository:** all packages listed above, the SDKs, the CLI, the OpenAPI specification and the documentation.
- **Owned by the company:** the repository and its history, the Parmana name, and the signing keys used for governance and releases. [CONFIRM: any proprietary component not in this repository, such as the hosted service or the governance UI deployment. Owner to state.]
- **Not in this repository:** vendor connectors (they live in separate connector services), and the hosted production deployment.
- **Patents, trademarks and registrations:** [TO FILL: owner to state, or "none filed".]

Claim to be stated precisely: the enforcement and evidence design is described publicly (see the technical paper and `docs/internal/CLAIMS.md`), so the design is not secret. What is valuable and proprietary, if anything, is for the owner to define and the data room to document.

---

## 5. Agent interfaces: MCP tools, skills and repository structure

- **MCP tools:** [TO FILL: state whether an MCP server is shipped, and its tools. Do not claim one unless the owner confirms it exists in the repository.]
- **Agent skills:** [TO FILL: state whether any skill files are shipped. None were found in this repository's top-level layout at the time of writing.]
- **Agent access path:** agents call the HTTP API (`/execute`, `/verification`, webhooks) through the SDKs or the CLI. Parmana checks only actions that leave through its gateway. It does not yet check an agent that calls a system directly (planned fix: RFC-0024, not built).

**Repository structure (top level):**

| Path                                                        | Contents                                            |
| ----------------------------------------------------------- | --------------------------------------------------- |
| `packages/`                                                 | Core workspace packages, including the API server   |
| `typescript/`, `python/`, `python-connector-sdk/`           | SDKs                                                |
| `openapi/`, `schemas/`, `postman/`                          | API specification, JSON schemas, Postman collection |
| `supabase/`, `docker/`, `docker-compose.yml`, `Dockerfile*` | Database and deployment files                       |
| `scripts/`, `tests/`, `evaluations/`                        | Build, verification and test tooling                |
| `docs/`                                                     | Developer, internal and site documentation          |
| `governance/`, `policies/`                                  | Governance records and policy definitions           |

---

## 6. Limits, stated up front

- Parmana checks only actions that leave through its gateway (gap G-129).
- Code on the same host that can read the server's environment can still read connector credentials (gap G-128).
- It limits what an agent can do, not what it says.
- The kill switch stops new execution. It does not recall actions already released.
- The verifier can show that a record matches a key. It cannot prove that the key belongs to Parmana.
- Internal reviews have been done (four internal passes, per `docs/dev/STATUS-AND-EVIDENCE.md`). **There has been no independent security audit.** [CONFIRM: any external audit commissioned or planned.]

The full, numbered list of claims and their evidence is in `docs/internal/CLAIMS.md`. The open gaps are in `docs/internal/VERIFICATION-GAPS.md`.

---

## 7. Customers

- **Paying customers:** none are claimed in this file. [CONFIRM AND FILL: number of paying customers, or "none".]
- **Design partners and pilots:** [TO FILL: anonymised count and stage only. Names belong in the data room.]
- **Production use:** one policy, `customer-refund` version 1.1.0, was approved in production on 2026-09-27. The refund connector was a mock service at the time of the local end-to-end run on 2026-09-20. [CONFIRM: whether any production traffic reaches a real refund system. The repository does not show this. Do not state it as fact until confirmed.]
- **Ideal customer profile:** an organisation that runs, or is piloting, AI agents that take actions in finance, ERP, CRM or infrastructure systems; that has an approval or audit duty for those actions; and that can run a self-hosted service. Economic buyers: finance, operations, or process owners. Technical buyers: CTO, platform or engineering leads. Evidence consumers: internal audit, risk and compliance.
- **Customers who left, and why:** [TO FILL: anonymise. Write "none" if none. Do not omit this section if any exist.]

---

## 8. Questions this file answers, and where the answer lives

- _Which parts are proprietary?_ Section 4. The design is public; anything beyond it is for the owner to define.
- _Why would a customer stop paying?_ Section 7 (customers who left). If that section is empty, the company has not yet had churn to report.
- _Is this in production?_ Section 7 and section 6. Read both before answering.
- _Is it audited?_ No independent audit is claimed (section 6).
- _Where can I verify a claim?_ `docs/internal/CLAIMS.md`, with each claim's evidence and tests.

---

_Checked against the repository at commit `7187216`. Items marked [TO FILL] or [CONFIRM] must be completed by the owner before this file is shared._
