# Parmana

> Interfaces, policies and storage formats may change without notice.

[![CI](https://github.com/pavancharak/parmana-core/actions/workflows/ci.yml/badge.svg)](https://github.com/pavancharak/parmana-core/actions/workflows/ci.yml)
[![CodeQL](https://github.com/pavancharak/parmana-core/actions/workflows/codeql.yml/badge.svg)](https://github.com/pavancharak/parmana-core/actions/workflows/codeql.yml)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D24-brightgreen)](package.json)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/pavancharak/parmana-core/badge)](https://scorecard.dev/viewer/?uri=github.com/pavancharak/parmana-core)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/15846/badge)](https://www.bestpractices.dev/projects/15846)

**Parmana makes sure AI follows the authority people give it.**

AI systems now take real actions for businesses: issuing refunds, paying suppliers, changing records. Parmana checks each action against the rules and approvals your business set, before it runs. If it matches, it goes ahead, once. If anything differs, it is stopped. Every decision is recorded in a way anyone can check.

Knowing who is acting is not enough, and being allowed into a system is not enough either. An AI can be let into a system and still not be allowed to make a particular decision there. Parmana checks the decision itself.

## The problem

Businesses are letting AI take actions that used to need a person. Two questions stand between that and running it for real:

- **Is this action within what we allowed?** A line in a prompt, such as "only refund up to 500", is not a control. The AI, or anything it reads, can ignore it. Access settings show who can reach a system. They don't show whether this action, for this amount, was allowed.
- **Can we prove what happened?** A log written by the same system that took the action is only that system's own account.

## How Parmana works

Parmana sits between whatever asks for an action and the systems that carry it out. It works in four steps:

1. **Rules.** You write down what each action may do, up to what amount, and when a named person must approve it. Rules are dated, so you always know what applied.
2. **Checks.** Each request is checked against your rules. If no rule covers it, it is stopped. If a rule needs a person, that person approves this one action, and the approval can be used once.
3. **Action.** Right before the action runs, Parmana checks it again against the approval. Only the approved action goes ahead, once. On the paths Parmana supports, the system passwords stay inside Parmana, so the AI never sees them.
4. **Record.** Each decision and result is saved in a tamper-proof record. Anyone can check it with the public key you choose to trust, without relying on Parmana.

Parmana doesn't decide what the AI should do. It decides whether the AI was allowed to do it, and keeps the record.

Parmana isn't an AI model or an AI system. It doesn't replace identity checks, AI security or AI governance. It works alongside them, at the point where an action would happen. [How Parmana compares](docs/site/how-parmana-compares.mdx) explains the difference.

## What you get

- **Clear rules.** Versioned, explicit rules for each action. If no rule covers it, it is stopped.
- **Approvals for one action.** A named, trusted person approves one action on one item. It can't be reused.
- **Per-AI permissions.** An AI system is given one permission at a time, with limits and an end date. Permissions are optional for each rule.
- **Passwords kept out of reach.** On supported paths, business system passwords stay inside Parmana.
- **Two people for rule changes.** One person proposes a change to a rule, an approver or a connected system, and a different person approves it.
- **Records anyone can check.** Tamper-proof records that can be checked without trusting Parmana.
- **An emergency stop.** Pauses new actions. It is off unless `KILL_SWITCH_ENABLED=true` is set. It doesn't undo actions already carried out, and it stops every caller at once.
- **Connectors.** Ways to connect the systems you already run. See [connectors](docs/dev/CONNECTORS.md).
- **Developer tools.** An HTTP interface with a public description, a TypeScript package, a Python package and a command-line tool. See [packages](docs/dev/PACKAGES.md).
- **Tests and evaluations.** An evaluation suite, automated tests, and mutation testing.

## Quick start

You need Node.js 24. The Node version is set in [package.json](package.json), and the Dockerfiles use 24 too. No `.env` file or credentials are needed to try it.

```bash
npm ci
npm run build
npm test
npm run evaluate
```

To run it locally, or with Docker, see [docs/dev/RUNNING.md](docs/dev/RUNNING.md).

## Repository layout

| Folder or file                                              | What it holds                                                        |
| ----------------------------------------------------------- | -------------------------------------------------------------------- |
| `packages/`                                                 | The core packages, including the server                              |
| `typescript/`                                               | The TypeScript package                                               |
| `python/`, `python-connector-sdk/`                          | The Python package and the connector kit for Python                  |
| `openapi/`, `schemas/`, `postman/`                          | The interface description, the data formats and a Postman collection |
| `supabase/`, `docker/`, `docker-compose.yml`, `Dockerfile*` | The database and the container setup                                 |
| `scripts/`, `tests/`, `evaluations/`                        | Build, check and test tools                                          |
| `docs/`                                                     | Guides and reference material                                        |
| `governance/`, `policies/`, `proof-audit/`                  | Governance, rules and audit material                                 |

The project is built with npm workspaces, TypeScript and Vitest. Its commands are listed in [package.json](package.json).

## Learn more

| Topic                                 | Read                                                                                                                                     |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| What Parmana does, and where it stops | [docs/dev/OVERVIEW.md](docs/dev/OVERVIEW.md)                                                                                             |
| How it is built                       | [docs/dev/ARCHITECTURE.md](docs/dev/ARCHITECTURE.md)                                                                                     |
| Connecting a system you run           | [docs/dev/CONNECTORS.md](docs/dev/CONNECTORS.md)                                                                                         |
| Developer tools and packages          | [docs/dev/PACKAGES.md](docs/dev/PACKAGES.md)                                                                                             |
| Tests, evidence and current status    | [docs/dev/STATUS-AND-EVIDENCE.md](docs/dev/STATUS-AND-EVIDENCE.md)                                                                       |
| An essay: can our tests be trusted?   | [docs/essays/why-we-are-testing-whether-our-tests-can-be-trusted.md](docs/essays/why-we-are-testing-whether-our-tests-can-be-trusted.md) |
| Contributing, security and licence    | [docs/dev/COMMUNITY.md](docs/dev/COMMUNITY.md)                                                                                           |
| Everything, indexed                   | [docs/dev/README.md](docs/dev/README.md)                                                                                                 |

Online documentation: [docs.parmanasystems.com](https://docs.parmanasystems.com).

## What Parmana doesn't do (yet)

We state the limits up front:

- It checks only actions that go through Parmana. An AI system that contacts a business system directly is not checked yet.
- It doesn't read or judge what an AI writes. It limits what the AI can do, not what it says.
- It doesn't prove your rules are right or lawful. It proves the rules were applied, and records what happened.
- Anyone who can read the server's settings on the same machine can still read the connector passwords.

Every claim about what Parmana does, with its evidence and known gaps, is listed in [docs/internal/CLAIMS.md](docs/internal/CLAIMS.md). Current status is in [docs/dev/STATUS-AND-EVIDENCE.md](docs/dev/STATUS-AND-EVIDENCE.md).

## Contributing, security and licence

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first. To report a security problem, follow [SECURITY.md](SECURITY.md), and don't open a public issue. Licensed under the [Apache 2.0 licence](LICENSE).
