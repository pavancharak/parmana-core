# Governance

This file says who makes decisions about Parmana's code, policies and community, and where those decisions are recorded. It describes what exists today.

## Who decides

- **Owner:** Parmana Systems Private Limited, which holds the copyright for the project. The owner decides project-level questions, including the roles in this file and the community programme.
- **Maintainers:** the people named in [.github/CODEOWNERS](.github/CODEOWNERS), who review changes to the paths they own. Today every path has one maintainer. When a second reviewer joins, the owner will name them on the security-sensitive paths (crypto, policy, auth, workflows), and review by them will be required through the main branch ruleset.
- **Contributors:** anyone who has a change accepted under [CONTRIBUTING.md](CONTRIBUTING.md). Contributors do not gain decision rights from a contribution alone.

## How decisions are made

- **Code and documentation changes** go through a pull request, with review by a code owner, the Developer Certificate of Origin sign-off, and the checks in CI.
- **Policy changes** go through the maker-checker approval process, and each approved change is recorded in [governance/policy-approvals.jsonl](governance/policy-approvals.jsonl). See [governance/README.md](governance/README.md).
- **Security issues** are handled privately, as described in [SECURITY.md](SECURITY.md).
- **Community programme decisions** (who may endorse, recognition rules, outside contributions) are made by the owner and recorded in the pull request or issue that changes the programme. Until the owner accepts a proposal, it is a draft; see the [contributor programme](https://github.com/pavancharak/parmana-community/blob/main/docs/CONTRIBUTOR-PROGRAM.md).

## Recording decisions

- Changes to the approval process and to published claims are recorded in the repository history and, for policy approvals, in the append-only log above.
- Community decisions are recorded in the pull request or issue that makes them.

## Changing this file

Changes to this file are proposed by pull request and need the owner's approval.
