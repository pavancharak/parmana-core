# Where the operator runbooks are now

The operator runbooks (key rotation, deployment, the kill switch and other procedures for running Parmana) are not in this repository. They moved to the private `parmana-docs` repository, under `internal/runbooks/`. parmana-core no longer publishes them, and a test (`tests/architecture/operator-runbooks-not-published.test.ts`) fails if a runbook file is added back here.

Earlier records in this repository still name runbook files, as `docs/internal/runbooks/<NAME>.md`. Those names refer to files in the private repository. Earlier entries are not rewritten. Each affected record has a dated note near its top.

Git history still contains the runbooks, because history is not rewritten. Anyone who cloned before the move still has the earlier copies.
