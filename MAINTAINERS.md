# Maintainers

This file says who looks after Parmana, what each role does, and how a new maintainer is added. It describes what exists today. For who decides what, see [GOVERNANCE.md](GOVERNANCE.md).

## Current maintainers

| Name                          | Role                 | Areas                                         |
| ----------------------------- | -------------------- | --------------------------------------------- |
| Pavan Charak (`@pavancharak`) | Owner and maintainer | All paths, until a second maintainer is named |

No second maintainer is named yet. GitHub does not let the author of a pull request approve it, and the main-protection ruleset requires one approval from a code owner. Until a second maintainer is named, a pull request opened from the owner's account can merge only if a second account with write access approves it, or the owner uses an admin bypass in GitHub's settings for that merge. [CODEOWNERS](.github/CODEOWNERS) lists the owner for every path.

## What a maintainer does

- Reviews pull requests in their areas, and approves them only after the checks in [CONTRIBUTING.md](CONTRIBUTING.md) pass.
- Checks that every commit has a `Signed-off-by` line and a verified signature. `main` accepts only signed commits.
- Keeps the audit and the open issues in step: a gap issue matches its audit entry, and closing it links to the evidence.
- Answers questions in Discussions and triages new issues. Issues with a level and an area are ready to take.
- Does not write or send endorsements unless they are the owner, as set out in [CONTRIBUTOR-PROGRAM](https://github.com/pavancharak/parmana-community/blob/main/docs/CONTRIBUTOR-PROGRAM.md).

## Adding a maintainer

1. The owner agrees the person and their areas.
2. The owner adds a row to the table above, with their handle and areas.
3. The owner adds the handle to [CODEOWNERS](.github/CODEOWNERS) for those areas, and adds them to the main-protection ruleset as a reviewer.
4. The new maintainer reads [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) and the audit's gap register before approving anything.

## Stepping down

A maintainer tells the owner. The owner removes them from the table, from CODEOWNERS and from the ruleset, and the maintainer's access is reviewed at that point.
