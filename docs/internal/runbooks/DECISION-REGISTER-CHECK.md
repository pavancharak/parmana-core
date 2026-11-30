# Decision register check

The decision register is checked by CI. A pull request that changes work a decision is still waiting on fails the check, until that decision is accepted. This runbook explains how it works, how to add or change a decision, and what each failure message means.

## What it is for

Some work should not land until a person has decided a question first: the load-test thresholds, the retention period for personal data, the operator read procedure. The check makes that order a control rather than a convention. It never makes a decision. It only refuses to let gated work through while a decision is open.

## The files

| File                                                                                        | Role                                                                                  |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [config/decision-register.json](../../../config/decision-register.json)                     | The decisions the check reads: id, status, review date, and the paths each one gates. |
| [scripts/check-decision-register.sh](../../../scripts/check-decision-register.sh)           | The check. Reads the changed file list from stdin.                                    |
| [.github/workflows/decision-register.yml](../../../.github/workflows/decision-register.yml) | Runs the check on pull requests to `main`, and daily to report overdue decisions.     |
| [docs/internal/DECISION-REGISTER.md](../DECISION-REGISTER.md)                               | The human-readable register. Its content must match the JSON.                         |

## What the check does

For a pull request, it compares the changed files with each decision's `gatesPaths`. It fails when:

- a changed file matches a gated path, and that decision's status is not `accepted` or `applied`;
- a decision has a status outside the allowed set: `proposed`, `open`, `accepted`, `applied`, `recorded`;
- a decision id appears more than once.

It warns, and does not fail, when an undecided decision (`open` or `proposed`) is past its `reviewBy` date. A warning says that the default applies only once the register is updated to say so. The check never applies a default itself.

On the daily schedule, the check has no changed files, so it reports only the overdue warnings.

## Adding a decision

1. Add an entry to `config/decision-register.json`, with a unique `id`, a `title`, a `status` (usually `proposed` or `open`), a `reviewBy` date, and the `gatesPaths` it holds. Use `[]` if it gates nothing.
2. Add the same decision to [docs/internal/DECISION-REGISTER.md](../DECISION-REGISTER.md).
3. Put the decision's record in the folder that holds its kind, for example `docs/internal/rfcs/RFC-0032-decisions/`.
4. Open a pull request. The check runs on it.

Adding a decision that gates a path is itself a reviewed change to the register. Keep `gatesPaths` as narrow as the work it protects.

## Accepting a decision

1. The owner accepts the decision in its record, with the date and the option chosen.
2. In the register JSON, change `status` to `accepted`. Change the human-readable register to match.
3. Merge that change. Gated work is then no longer blocked by this decision.

A decision is `applied` once the work it approved has been done, for example a migration. An `applied` decision also no longer blocks anything.

Do not change a status to `accepted` without the owner's decision in writing. The check trusts the register, so the register is the record of what has been decided.

## Gating a path

Add the path to a decision's `gatesPaths` to hold work there until the decision is made. Paths are matched with shell patterns:

- `scripts/load-test/**` matches everything under that folder.
- `supabase/migrations/*handbook*` matches any migration whose name contains `handbook`.

The patterns are not expanded against the filesystem, so a pattern that matches nothing yet still holds future files.

## Failure messages

| Message                                                                        | Meaning                                           | What to do                                                                                                                       |
| ------------------------------------------------------------------------------ | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `Blocked by an undecided decision: <id> (<status>) gates <file> via <pattern>` | The change touches work held by an open decision. | Get the owner's decision, then accept it in the register. Or move the change out of the gated path, if it does not belong there. |
| `<id> has a status that is not allowed.`                                       | The status is not one of the five allowed values. | Correct the status.                                                                                                              |
| `Decision id <id> appears more than once.`                                     | Two entries share an id.                          | Keep one entry, and correct the other.                                                                                           |
| `Overdue: <id> (review by <date>)` (warning)                                   | The review date has passed with no decision.      | The owner decides, or the default is applied and the register records it.                                                        |
| `jq is required.` or `... is missing.`                                         | The check cannot run.                             | Fix the environment or the path.                                                                                                 |

## Testing the check locally

Pipe a list of changed files into the script, with the register and an optional date:

```
printf 'scripts/load-test/run.ts\n' | scripts/check-decision-register.sh config/decision-register.json 2026-12-01
```

It prints the result and exits 0 (pass) or 1 (fail). Pass a date to test overdue warnings.

## Limits

- **It protects only the paths listed in `gatesPaths`.** A path nobody has listed is not protected. Holding future work is done by listing it before the work starts. The current gates are the load-test tooling (D1), the handbook migration (D8), the suspension and operator read code (D6 and D4), and the phase 3 tenant migrations and storage (the phase 3 start decision). Anything else needs its own gate, added in a reviewed change to the register.
- **The readable register must match the JSON.** The check fails when a decision has no row in the readable register, or when the row's open or recorded status disagrees with the JSON. It does not check the other words in the row.
- **It cannot tell whether an accepted decision was accepted properly.** That depends on the owner's written decision and on the register being reviewed.
- **The workflow has run on GitHub.** The first run on a pull request passed and checked the changed files. The check is tested in CI.

## Who decides

The owner accepts decisions. The check enforces what the register says. Changes to the register, the script, or the workflow go through a reviewed pull request.
