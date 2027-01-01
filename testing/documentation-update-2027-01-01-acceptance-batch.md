# Documentation update: the acceptance specification, gap report and trace

- **Date:** 2027-01-01
- **Trigger:** "document all", after the specification was saved (#1160), the gap report's test results were recorded (#1161), and the Partial rows were traced (#1162, open)
- **Commit:** see `git log` on `claude/document-acceptance-batch`
- **Branch:** `claude/document-acceptance-batch`

## Documents checked

| Document                                   | Changed | Reason                                                                           |
| ------------------------------------------ | ------- | -------------------------------------------------------------------------------- |
| `docs/product/ACCEPTANCE-CRITERIA-SPEC.md` | no      | Saved in #1160 as the owner wrote it. Open questions are recorded in it.         |
| `docs/product/ACCEPTANCE-GAP-REPORT.md`    | no here | Test results in #1161 (merged). Partial-row trace in #1162 (open).               |
| `docs/assurance/OPEN_ITEMS.md`             | yes     | Added ACC-1 to ACC-6 for the gaps and open questions the report found.           |
| `docs/ACCEPTANCE_CRITERIA.md`              | no      | Not changed. Reconciling it with the specification is an owner decision (ACC-6). |
| `docs/ASSURANCE_DECISIONS.md`              | no      | No owner decision was made in this batch.                                        |
| `CLAUDE.md`                                | no      | No change to instructions.                                                       |

## Checks

- [x] Each claim was checked against GitHub: #1160 and #1161 are merged; #1162 is open.
- [x] CI run 2738 on `main` at `1ffd297` passed `build-and-test`, which runs `npm test` with Postgres.
- [x] Local test runs: 96 TypeScript tests passed. Four Postgres tests failed only because the container has no database. The Python parity test passed, 6 of 6.
- [x] Only test names were checked for the trace, not test bodies.
- [x] `npx prettier --check` passes on the changed files.

## Not verified

- AUT-006 revocation: no test identified by name.
- The five Not verified criteria (DEC-006, AUT-008, SYS-001, SYS-006, EXE-008).

## Open items

1. ACC-1 to ACC-6 in the open-items register.
2. Merge #1162 to record the trace in the gap report.
