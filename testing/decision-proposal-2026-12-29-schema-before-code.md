# Decision proposal: code must not serve ahead of its database schema

- **Reference:** Proposed (not yet numbered; next free number after D5 in `docs/ASSURANCE_DECISIONS.md`)
- **Source:** Production incident, 2026-12-29: `POST /external-connectors/changes` returned HTTP 500 because `external_connector_changes.parameter_schema` did not exist.
- **Date recorded:** 2026-12-29
- **Owner:** Pavan Charak

## Question

How do we stop code that needs a migration from running against a database that does not have it, permanently rather than by remembering to apply migrations?

## What happened

- Migration `20261222120000_add_parameter_schema_to_external_connectors.sql` was merged to `main` and deployed to Vercel.
- The production apply workflow (`.github/workflows/migrations-production.yml`) waits for manual approval in the `production.` environment, so the migration stayed pending while the new code served traffic.
- Every request that touched the new column failed with a 500. The daily drift job (`migration-drift.yml`) is designed to fail while a migration is pending, but nothing acted on that failure.
- The same window showed every policy-integrity check failing with a missing KMS alias (`alias/default`). That is a separate defect and is tracked as OPS-1 in `docs/assurance/OPEN_ITEMS.md`.

## Options considered

1. **Keep the current process and watch the drift job.** Cheapest. It already failed in this incident and nobody was alerted. Does not stop the 500s.
2. **Gate the production deploy on the migration state.** A production deploy from `main` runs only when the production database has every migration in `supabase/migrations/` recorded. Prevents new code from being deployed ahead of its schema. Does not cover a later migration that is merged while the code is live.
3. **Make the running service check its schema and fail closed.** On start, and on a timer, the service reads the latest migration recorded in the database and compares it with the latest file the build contains. If the database is behind, the service refuses writes with `503 schema_behind` and reports the state on `/health`. Covers both cases: a deploy that ran ahead, and a migration that is late. Costs one extra read and needs the runtime role to read `supabase_migrations.schema_migrations`.
4. **Apply migrations automatically before the deploy.** Removes the manual approval the owner put there on purpose. Rejected: a migration against live data needs a reviewer.

## Recommendation

Options 2 and 3 together. Option 2 is the gate that prevents the outage. Option 3 is the guard that keeps a service from writing against a schema it does not understand, which is the failure that actually reached customers. Option 4 stays rejected, and the manual approval stays.

Details to settle in the implementation PR:

- The required migration name is generated at build time from `supabase/migrations/`, not typed by hand.
- The check reads `parmana_schema_migrations`, the table the migration tool writes. The runtime role needs `SELECT` on it. Today the service connects with the role in `DATABASE_URL`, which can already read it. When the connection moves to `parmana_app`, that role needs the same grant in a migration.
- Reads stay allowed when the schema is behind. Only writes refuse, so the service can still report and be investigated.
- Tests: a unit test for the comparison, a test that a write returns `503 schema_behind` when the database is behind, and the existing architecture test for entry points.
- The drift job's secret (`SUPABASE_DB_READER_PASSWORD`) must exist in the repository. If it does not, the job fails for that reason and not for the one it is meant to show. Check this first.

## Owner decision

Approved by the owner on 2026-12-29 (options 2 and 3, recommended together).

## Effect on the documents

| Document                       | Change                                                                                 |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| `docs/assurance/OPEN_ITEMS.md` | Add an item for options 2 and 3 once approved. OPS-3 and OPS-5 refer to this decision. |
| `docs/ASSURANCE_DECISIONS.md`  | Record the decision number and outcome once the owner decides.                         |

## Not changed by this decision

- The manual approval on production migrations.
- The migration tool, and its rule that the consolidated SQL is never re-applied to production.
- Score policy, phase exit criteria and acceptance principles in `docs/ASSURANCE_TESTING_PLAN.md`.

## Implementation (branch `claude/schema-gate`)

- `scripts/write-migration-manifest.ts` writes `packages/api/src/schema/migrationManifest.ts` from `supabase/migrations/`. The committed file is checked by `migration-manifest.test.ts`.
- `packages/api/src/schema/schemaGate.ts` reads `parmana_schema_migrations` without writing, caches the result for 15 seconds, and refuses non-GET requests with `503 schema_behind` (or `schema_unknown` when the check fails). The response gives a count of pending migrations, not their names.
- `/ready` reports `schema.state`, and returns 503 when the database is behind or unknown. `/health` is unchanged, so liveness does not depend on the database.
- Both entry points (`api/index.ts` and `startServer.ts`) pass `schemaGateFromEnvironment()`. The gate is off in tests and on the in-memory store.
- Tests: `schema-gate.test.ts` (17 cases) and `migration-manifest.test.ts`. The API unit and architecture suites pass: 167 files, 1509 tests, 1 expected fail.

### What this does not do

- **A deploy is not blocked.** Vercel still deploys `main` without waiting for the migration. What changed is that a deploy which runs ahead of its schema refuses writes, instead of failing with 500s on each request. Blocking the deploy itself needs Vercel or a required check on `migration-drift.yml`, which is an owner setting.
- **The reader secret is unchecked.** `SUPABASE_DB_READER_PASSWORD` still needs to exist for the drift job to be useful. Not checked from this session.
- **Production is not yet on this build.** Merging and deploying it is a separate step, to be done after review.

## Open items

1. Owner to choose options 2 and 3, or name a different option.
2. Confirm whether `SUPABASE_DB_READER_PASSWORD` exists in the repository secrets.
3. Separate decision for OPS-1 (KMS alias), which this proposal does not cover.
