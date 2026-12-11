# Pitch evidence: what the AI session was asked to do, and what it did

This page is an index. It does not restate results. Each row points to an entry in
[ASSURANCE_RESULTS.md](ASSURANCE_RESULTS.md), where the command, runtime and figures are recorded,
and says what this clone or GitHub shows about the commit that entry names.

## Scope rule

An entry is included only if it has an explicit `Run by: session` line. That line is the log's own
record that the AI session ran the check, at the owner's direction. Nothing else is counted.

- **Included:** 27 entries (26 runs and one owner decision recorded by the session, which ran no check). The dated entry that adds this index (2026-12-11) also carries a session run-by line, so the script counts 28 once it is committed.
- **Excluded, no `Run by: session` line:** entries at lines 24 (no runtime attribution), 51 (owner's Windows
  machine), 106, 137, 373 and 496 (Linux sandbox, no `Run by` line), 429 and 446 (runtime not measured),
  plus dated corrections at lines 335, 341 and 467. These are not counted here, even where they may have
  been run in a session. Their absence is not a finding against them.

Re-generate the list and the SHA checks with:

```
git fetch origin
python3 docs/pitch-evidence/index_entries.py
```

## What "Y" and "N" mean

- **Y:** the commit object exists in the clone after `git fetch origin`. Its branches are listed in the table.
- **N:** the object is not in this clone and `git fetch origin <sha>` was refused. The commit may exist
  on GitHub or in a local clone that was not fetched. It has not been verified here.
- **A SHA existing does not prove the result.** The result is reproduced only by running the entry's
  command at that commit (see "Re-run" below).

## The entries

| #   | Log line | Entry (date, subject)                                            | Commit named in entry                  | Status in this clone (checked 2026-12-11)                                                                    |
| --- | -------- | ---------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 1   | L169     | 2026-11-14, PoAE benchmark runner                                | `d7b4e48d`                             | Y, on `origin/claude/d19-governance-everywhere`                                                              |
| 2   | L225     | 2026-11-14, PoAE benchmark re-run after D9                       | `035e1697`                             | Y, on `origin/claude/d19-governance-everywhere`                                                              |
| 3   | L262     | 2026-11-14, PoAE all implementable tests, connector hash         | `bbe92321`                             | Y, on `origin/claude/d19-governance-everywhere`                                                              |
| 4   | L304     | 2026-11-14, frozen-core enforcement test and probe               | `5b7d2c3c`                             | Y, on `origin/claude/d19-governance-everywhere`                                                              |
| 5   | L347     | 2026-11-14, full suite on PR #634 head                           | `70aac76c`                             | Y, on `origin/claude/d19-governance-everywhere`                                                              |
| 6   | L513     | 2026-11-27, outcome-store fix and gateway wiring tests           | `799fcab`, `a197a1b`                   | N, both                                                                                                      |
| 7   | L558     | 2026-11-27, full suite and database tests on PostgreSQL 16       | `e0e0a98`, `799fcab`, `a197a1b`        | N, all three                                                                                                 |
| 8   | L593     | 2026-11-27, end-to-end runtime record, checked by verifier       | `42837e9` (core), `4eb6dff` (verifier) | core N; verifier Y (commit present in the local `parmana-verifier` clone)                                    |
| 9   | L629     | 2026-11-27, follow-up on the four limits                         | `bd2a617` (core), `4eb6dff` (verifier) | core N; verifier Y                                                                                           |
| 10  | L671     | 2026-12-06, D33 item 4, runtime unit suite                       | `f10f1ad` (base `c260f03`)             | `f10f1ad` N; `c260f03` Y, present locally, on no `origin` branch                                             |
| 11  | L707     | 2026-12-09, Vitest resolves 14 packages to src (PR #940)         | `ae235aa` (parent `9d0fda7`)           | Y, on `origin/claude/great-dijkstra-s2p32j`; `9d0fda7` Y, on `origin/ccr-56be3a77-ya84iu`                    |
| 12  | L748     | 2026-12-09, correction and full-suite re-run                     | `9a06fc7`                              | Y, on `origin/claude/great-dijkstra-s2p32j`                                                                  |
| 13  | L769     | 2026-12-09, policy v2 decision path and idempotency              | `87b98a01`                             | N                                                                                                            |
| 14  | L805     | 2026-12-09, policy v2 open items V2-1 to V2-4, full suite        | `9b5a3a6b`                             | Y, on `origin/main` and `origin/ccr-56be3a77-ya84iu`. Verified on GitHub (see below)                         |
| 15  | L843     | 2026-12-09, Postgres serialisation proof, policy v2              | `c9fd4c80`                             | N                                                                                                            |
| 16  | L879     | 2026-12-09, cross-process serialisation tests                    | `45b05f20`                             | N                                                                                                            |
| 17  | L917     | 2026-12-09, SDK mutation checks, idempotency header              | `f2121124`                             | N                                                                                                            |
| 18  | L949     | 2026-12-09, commit signature verification on GitHub              | `617e6d1e`, `9b5a3a6b`                 | `617e6d1e`: exists on GitHub (returned by the API), not fetchable into this clone. `9b5a3a6b`: Y, see row 14 |
| 19  | L978     | 2026-12-09, owner decision D36                                   | none (no command)                      | Record only. No check run                                                                                    |
| 20  | L998     | 2026-12-09, mutation runs on idempotency logic                   | `d2d2dfca`                             | N                                                                                                            |
| 21  | L1035    | 2026-12-09, mutation runs on nonce recording and review identity | `a6ec5aa7`                             | N                                                                                                            |
| 22  | L1069    | 2026-12-09, mutation run for the pre-commit nonce spend          | `a4130832`                             | N                                                                                                            |
| 23  | L1100    | 2026-12-09, empty tutorial policy file removed                   | `cea7ebcb`                             | N                                                                                                            |
| 24  | L1134    | 2026-12-09, example runner selection and README commands         | `4731f006`                             | N                                                                                                            |
| 25  | L1174    | 2026-12-09, unused scenario policy copies removed                | `f7735cc1`                             | N                                                                                                            |
| 26  | L1204    | 2026-12-09, read-only export script for v1 policies              | `725969ca`                             | N                                                                                                            |
| 27  | L1233    | 2026-12-09, open items register brought up to date               | `39389768`                             | N                                                                                                            |

Summary: 8 entries (rows 1–5, 11, 12, 14) name a commit present in this clone. Row 18 names a commit that GitHub
returns but this clone could not fetch. Rows 8 to 10 have only a partial match: a verifier or base commit is present
locally, but the commit the entry names is not. The other 14 entries (rows 6, 7, 13, 15 to 17, 20 to 27) name a
commit not present here at all. Row 19 is a decision record with no check. Rows 1 to 27: 8 + 1 + 3 + 14 + 1 = 27.

## Checks run for this page (2026-12-11, the session's own work)

These are the only checks the session ran for this page. No test suite was run and no assurance result
was produced.

1. `git fetch origin --prune`: completed with tag updates and no error shown. The clone then has 80 remote-tracking refs.
2. `git cat-file -e <sha>^{commit}` for each SHA in the table: results as above.
3. `git merge-base --is-ancestor 9b5a3a6b origin/main`: Y.
4. `gh api repos/pavancharak/parmana-core/commits/9b5a3a6b --jq '.commit.verification | {verified, reason}'`
   returned `{"reason":"valid","verified":true}`.
5. `gh api repos/pavancharak/parmana-core/commits/617e6d1e --jq '.sha'` returned
   `617e6d1eba0e04268e2642b4fa983b2691c8abde`. The commit exists on GitHub. `git fetch origin 617e6d1e`
   was refused by this clone's remote.
6. `git -C parmana-verifier cat-file -t 4eb6dff` returned `commit`.
7. `python3 docs/pitch-evidence/index_entries.py` reported 27 entries with a session run-by line.

## Re-run, for anyone checking a result

For an entry whose commit is Y:

```
git worktree add ../evidence-check <sha>
cd ../evidence-check
# use the Node version in .nvmrc, then run the command shown in the entry
npm ci
npm run build:packages
node_modules/vitest/vitest.mjs run tests/assurance/poae
```

The command is in the entry's `Command` line. Compare the figures with the entry's table.
For GitHub commit checks, use `gh api repos/pavancharak/parmana-core/commits/<sha>`.

## What is not shown here

- **Results at the missing commits are not verified.** That covers the 14 with no match and the commit each of rows 8 to 10 names. The log names them, but neither this clone nor
  GitHub's API (for the ones tried) returned them. Someone with access to the branches that contained them
  would need to confirm them.
- **Several entries name uncommitted working-tree changes.** Their SHA is a base, not the checked state.
  The entries say so: L809 ("cannot name its own SHA"), L847 and L883 (uncommitted changes), and L921 (changes in
  the entry's own commit). Those runs cannot be reproduced from the named SHA alone.
- **Earlier numbers do not reconcile.** The 2026-11-14 crypto mutation score recorded as 92.3% was not
  reproduced in a later run (91.3%). The log says the difference is unexplained (entry at L51, excluded
  from this index because it ran on the owner's machine).
- **No production data was used.** The v1 policy export ran against a test database only (entry at L1204).
- **Mutation scores are not MS values for the research draft.** The log records this itself.
- **A passing run is not a verdict on the system.** The log keeps open items, including one failing test
  (CE-02) that was later fixed. Read the open-items section of each entry.

## Not claimed

- That any entry's result holds on a commit not named in the entry.
- That the owner's machine runs (excluded) were reproduced.
- Anything about production, deployment, or third-party audit. None is recorded in the log entries indexed here.
