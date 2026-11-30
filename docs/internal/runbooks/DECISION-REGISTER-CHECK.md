# Decision register check

A pull request that changes work a decision is still waiting on fails CI until that decision is accepted. This runbook covers what the check does, the files it reads, how to add, gate, accept and retire a decision, how to read each failure, how it was tested, and what it does not protect.

The check never makes a decision and never applies a default. It only refuses gated work while a decision is open, and it reports decisions that are overdue.

## 1. The files

| File                                                                                        | Role                                                                                                                                                       | Changed by                                     |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| [config/decision-register.json](../../../config/decision-register.json)                     | The decisions the check reads. Each entry has an `id`, `title`, `status`, `reviewBy`, `gatesPaths` and `registerLabel`. The top level names `registerDoc`. | The owner decides, and the change is reviewed. |
| [docs/internal/DECISION-REGISTER.md](../DECISION-REGISTER.md)                               | The human-readable register: every decision, with status, date and owner note.                                                                             | Kept in step with the JSON.                    |
| [scripts/check-decision-register.sh](../../../scripts/check-decision-register.sh)           | The check. Reads the changed file list from stdin. Takes the register path and an optional date.                                                           | Reviewed like any code.                        |
| [.github/workflows/decision-register.yml](../../../.github/workflows/decision-register.yml) | Runs the check on pull requests to `main`, and daily at 06:23 UTC to report overdue decisions.                                                             | Reviewed like any workflow.                    |
| The decision's own record, for example [RFC-0032-decisions/](../rfcs/RFC-0032-decisions/)   | The question, the options, the owner's decision and its date.                                                                                              | The owner.                                     |

The JSON is the machine's copy. The readable register is the record people read. The check makes them agree on the points it can test.

## 2. What the JSON holds

The JSON holds every decision that is still open or proposed, every decision that gates a path, and the phase 3 gate. An accepted decision that gates nothing may be left out of the JSON. It stays in the readable register.

The current entries are:

| Id                               | Status   | Gates                                                             | Label in the readable register |
| -------------------------------- | -------- | ----------------------------------------------------------------- | ------------------------------ |
| `RFC-0032-D1-thresholds`         | open     | `scripts/load-test/**`                                            | RFC-0032 D1                    |
| `RFC-0032-D6-suspension`         | proposed | `packages/api/src/tenant-suspension/**`                           | RFC-0032 D6                    |
| `RFC-0032-D8-handbook-retention` | open     | `supabase/migrations/*handbook*`                                  | RFC-0032 D8                    |
| `RFC-0032-D4-operator-read`      | proposed | `packages/api/src/operator-read/**`                               | RFC-0032 D4                    |
| `PRG-D3-licences`                | recorded | none                                                              | PRG-D3                         |
| `RFC-0032-phase3-start`          | proposed | `supabase/migrations/*tenant*`, `packages/storage/src/**/tenant*` | RFC-0032 phase 3               |

## 3. What the check does

For a pull request, the workflow passes the changed files to the script. The script fails when:

- **A gated path is changed and its decision is not accepted or applied.** Any status other than `accepted` or `applied` blocks the paths it gates.
- **A status is not allowed.** Allowed: `proposed`, `open`, `accepted`, `applied`, `recorded`.
- **An id appears twice.**
- **The readable register is missing.** `registerDoc` names a file that does not exist.
- **A decision with a `registerLabel` has no row.** The row must have that label in its first column, after trimming spaces.
- **The row's status disagrees with the JSON.** An `open` or `proposed` decision needs its row to contain the word "open" or "proposed". A `recorded` decision needs its row to contain "recorded". Any other status is not checked against the row.

It warns, and does not fail, when an `open` or `proposed` decision is past its `reviewBy` date.

On the daily schedule there are no changed files, so the check reports only the sync result and the overdue warnings.

## 4. Adding a decision

1. Write the decision's record in the folder for its kind, with the question, the options, a recommended default if one is safe, and an empty owner-decision line.
2. Add an entry to the JSON: a unique `id`, a `title`, a `status` (`proposed` or `open`), a `reviewBy` date, the `gatesPaths` it holds (`[]` if it gates nothing), and the `registerLabel` that its row will carry.
3. Add a row to the readable register with the same label in the first column. Its status word must be "open", "proposed" or "recorded", to match the JSON.
4. Run the check locally (section 8). Open the pull request. The check runs on it.

Adding a decision that gates a path is itself a reviewed change. Keep `gatesPaths` as narrow as the work it protects.

## 5. Gating a path

Add the path to a decision's `gatesPaths` before the work starts. Patterns are shell globs, matched against the changed file names:

- `scripts/load-test/**` matches everything under that folder.
- `supabase/migrations/*handbook*` matches any migration whose name contains "handbook".

Patterns are matched without expanding them against the filesystem. A pattern that matches nothing yet still holds future files.

## 6. Accepting a decision

1. The owner accepts the decision in its own record, with the date and the option chosen. Nobody else accepts it.
2. In the JSON, change `status` to `accepted`. In the readable register, change the row to say accepted, with the date.
3. Merge that change. The work it gated is no longer blocked by this decision.

A decision whose approved work has been done becomes `applied`. Both `accepted` and `applied` stop the decision blocking anything.

Do not change a status without the owner's written decision. The check trusts the register, so the register is the record of what has been decided.

## 7. Retiring a decision

When a decision no longer gates anything and is accepted or applied, remove its `gatesPaths` or the entry. Keep the readable register's row, because the readable register is the history.

## 8. Testing the check locally

Pipe the changed files into the script, with the register and an optional date:

```
printf 'scripts/load-test/run.ts\n' | scripts/check-decision-register.sh config/decision-register.json 2026-12-01
```

It prints the result and exits 0 (pass) or 1 (fail). A date after a `reviewBy` shows the overdue warnings.

The cases below were run during the build of the check. Each should give the stated result:

| Case                                                             | Expected                  |
| ---------------------------------------------------------------- | ------------------------- |
| No gated paths changed                                           | pass                      |
| A gated path with its decision open (`scripts/load-test/run.ts`) | fail, naming the decision |
| A gated migration with the retention decision open               | fail, naming the decision |
| An unrelated migration                                           | pass                      |
| The same gated path once its decision is accepted                | pass                      |
| A status outside the allowed set                                 | fail                      |
| A duplicate id                                                   | fail                      |
| A decision past its review date                                  | warning, and pass         |
| A `registerLabel` with no row in the readable register           | fail                      |
| A row whose status disagrees with the JSON                       | fail                      |
| A phase 3 migration while the phase 3 decision is open           | fail                      |

The first two cases of the handbook pattern once failed to block, because the shell expanded the pattern against real files. The pattern is now split without expansion, and the case passes.

## 9. Failure messages

| Message                                                                        | Meaning                                                    | What to do                                                                                    |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `Blocked by an undecided decision: <id> (<status>) gates <file> via <pattern>` | A changed file is held by a decision that is not accepted. | Get the owner's decision and accept it (section 6), or move the change out of the gated path. |
| `<id> has a status that is not allowed.`                                       | The status is not one of the five allowed values.          | Correct the status.                                                                           |
| `Decision id <id> appears more than once.`                                     | Two entries share an id.                                   | Keep one, and correct the other.                                                              |
| `registerDoc <path> is missing.`                                               | The readable register is not at the path the JSON names.   | Restore the file, or correct `registerDoc`.                                                   |
| `<id> has no row labelled "<label>" in <doc>.`                                 | The readable register is missing the decision's row.       | Add the row, with the label in its first column.                                              |
| `<id> is <status> in the register, but its row in <doc> does not say so.`      | The row's status word disagrees with the JSON.             | Update the row, or the JSON, so they agree.                                                   |
| `<id> is recorded in the register, but its row in <doc> does not say so.`      | As above, for a recorded decision.                         | Update the row to say recorded.                                                               |
| `Overdue: <id> (review by <date>)` (warning)                                   | The review date has passed with no decision.               | The owner decides. The default applies only once the register says so.                        |
| `jq is required.` or `... is missing.`                                         | The check cannot run.                                      | Fix the environment or the path.                                                              |

## 10. How it was tested

- **Locally, during the build.** The cases in section 8 were run against the register. The handbook case first failed to block, and that was fixed. The sync cases were run against a register with a missing label, and one with a mismatched status. Both failed as intended.
- **On GitHub.** The workflow ran on pull request #851. The first run passed, and its log shows "Decision register check passed. Changed files checked: 3."

The sync check was tested locally after its row lookup was changed to ignore column padding. That change was needed because Prettier had re-aligned the readable register's table.

## 11. What it does not protect

- **Paths that nobody has listed.** A change to an unlisted path is not checked. Gates are added deliberately, by a reviewed change to the JSON.
- **The meaning of a row.** The sync check tests the status word in a row, not the whole row. A row can be wrong in its other words.
- **Whether a decision was accepted properly.** That depends on the owner's written decision and on the records being reviewed.
- **Whether an accepted decision still holds.** A decision remains accepted after its circumstances change, until someone reopens it. Review dates exist to prompt that.

## 12. Maintenance

- **Once a month,** review the overdue warnings from the daily run, and decide each one or let its default apply, recorded in the register.
- **When a decision is accepted,** update the JSON and the readable register in the same change, and remove any gate that no longer applies.
- **When the check changes,** run every case in section 8 again before merging, and record the result in the pull request.

## Who decides

The owner accepts decisions. The check enforces what the register says. Changes to the register, the script, the workflow or this runbook go through a reviewed pull request.
