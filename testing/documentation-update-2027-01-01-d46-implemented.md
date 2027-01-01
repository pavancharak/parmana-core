# Documentation update: D46 implemented

- **Date:** 2027-01-01
- **Trigger:** "update the docs for D46", after step 4 was merged (#1171)
- **Branch:** `claude/docs-d46-implemented`

## Documents checked

| Document                                                     | Changed | Reason                                                                                                                  |
| ------------------------------------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_DECISIONS.md`                                | yes     | D46 gets a status section listing steps 1 to 4 and their pull requests. The effect table now says ACC-2 is implemented. |
| `docs/assurance/OPEN_ITEMS.md`                               | yes     | ACC-2 is marked implemented, not pending.                                                                               |
| `docs/product/D45-D46-IMPLEMENTATION-PLAN.md`                | yes     | Status section: D46 implemented, D45 not started.                                                                       |
| `docs/product/ACCEPTANCE-GAP-REPORT.md`                      | yes     | PRV-002 moves from Partial to Met, with its tests as evidence. Summary counts recounted.                                |
| `testing/documentation-update-2027-01-01-d46-implemented.md` | yes     | This record.                                                                                                            |
| `CLAUDE.md`                                                  | no      | No change to instructions.                                                                                              |

## Gap report counts

Criteria: 26 Met, 10 Partial, 0 Not met, 2 Not verified (38 total). Recounted from the table. The end-to-end scenario counts are unchanged.

## Checks

- `npx prettier --write` was run on the changed Markdown files.
- Not run: the Postgres revoke. It needs a database, which this container does not have. The unit tests and CI's integration tests cover it.

## Not changed

- D45 and its implementation.
- The acceptance specification and `docs/ACCEPTANCE_CRITERIA.md`.
