# RFC-0032 D1 follow-up: 1,000-tenant load test plan (proposed)

- **Reference:** RFC-0032-D1-follow-up
- **Status:** Proposed. The thresholds need the owner's decision. Nothing has been run.
- **Owner:** Pavan Charak
- **Depends on:** [RFC-0032-D1-tenant-limits.md](RFC-0032-D1-tenant-limits.md), accepted on 2026-11-30 (soft limit of 100 until this test passes).

## Scope

- Seed 1,000 tenants, each with a realistic share of policies, approvals, decisions and evidence, in a **staging** database. Never production.
- Measure the governed queries that will carry a tenant filter in phase 3: policy lookup, approval verification, execution write, and trust record read.
- Run each query under the same tenant filter a real request would use, with `EXPLAIN (ANALYZE, BUFFERS)` recorded.

## Pass criteria (to be set by the owner)

- p95 latency for each governed query, at 1,000 tenants, within a threshold the owner names. The threshold is not proposed here, because no baseline exists yet.
- No query falls back to a sequential scan on a tenant-scoped table. Any that does gets an index in the plan, and is re-tested.
- Measured on the same instance size as production (currently Nano, Mumbai), so the numbers transfer.

## What happens next

1. Owner sets the thresholds in this record.
2. Staging seeded with 1,000 tenants.
3. Run the tests. Record the results and the plans in the RFC.
4. The 100-tenant soft limit (D1) is lifted only when every pass criterion is met.

## Decision needed

- [ ] Accept this plan.
- [ ] Owner sets the p95 thresholds: ______

Owner decision, date, and reason: ______
