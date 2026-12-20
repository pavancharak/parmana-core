# Policy v1 to v2 migration plan

- **Status:** plan for owner review. No code is changed by this document, and nothing is removed.
- **Decision it depends on:** D31 (`docs/ASSURANCE_DECISIONS.md`). v2 becomes the only policy language, but "the v1 validator stays in place until the switch to v2 is approved and proven."
- **Owner:** Pavan Charak

## What exists today

**v1 is still live.** The v1 classes in `packages/policy/src` (`PolicyEngine`, `PolicyRouter`, `PolicyRegistry`, `FilePolicyRepository`, `PostgresPolicyRepository`) are used by the execute route, the runtime engine, approvals, replay and the execution gateway. Removing them breaks those paths.

**v2 is off by default.** `PARMANA_POLICY_V2_DECISIONS` is unset unless enabled, and the enablement runbook covers only the first deployment.

**Inventory of v1 policies in the repository** (observed, by parsing each file):

| Group                                    | Count | Note                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full v1 shape (`policyId`, `rules`, ...) | 34    | Fixtures and examples. Test and sample data, not production policies.                                                                                                                                                                                                                                                                                                                                     |
| Older shape (`name`, `version`)          | 3     | `examples/scenarios/expense-approval`, `examples/scenarios/purchase-order`, `examples/tutorials/01-hello-world`. The two scenario copies were not read by their scripts, which load `fixtures/policies`; they were removed. `01-hello-world` is read by its script and by a path-traversal regression test, so it stays as it is. Whether the older shape loads under the v1 schema has not been checked. |
| Does not parse                           | 0     | Was 1 (`examples/tutorials/04-policy-router/policy.json`, empty). Removed in the commit that adds `example-policy-files.test.ts`.                                                                                                                                                                                                                                                                         |

**The production inventory is not in the repository.** v1 policies are stored in Postgres through `PostgresPolicyRepository`. Their count, versions and rules must be read from the production database. This plan cannot inventory them from here.

## Why a converter is not enough

The formats differ in structure, so a mechanical conversion can produce a policy that parses but decides differently:

- **Rules.** A v1 rule has `id`, `condition` and `outcome`. A v2 rule has `id`, `tier`, `when` and `outcome`. The v2 tier (`refuse`, `tier 2`, and so on) must be chosen for each rule. v1 has no tier, so the choice is a judgement, not a field copy.
- **Provenance.** v2 requires every signal to say where it comes from (`sourced`, `approved`, `untrusted`). v1 has `signalSources` and `approvalSignals`, which map onto some of these, but not all. A v1 fact the caller declares has no v2 counterpart that is safe by default.
- **Sourced facts.** A v2 sourced signal needs `source`, `claim`, `subject`, `maxAgeSeconds` and `parameters`. v1 does not hold `maxAgeSeconds`, so that value must be set by a person, not inferred.
- **Approvals.** v2 approvals are scoped (`approvalFor`, `scope: exact`) and signed. v1 `approvalSignals` do not carry the same scope, so a converted approval may cover more than the v1 one did.
- **Review and thresholds.** v2 has a `review` block and `thresholds`. v1 has neither in the same form.

So each policy needs a person to confirm the mapping, and the result needs a comparison against v1 before it is trusted.

## Plan

1. **Inventory production.** Run `DATABASE_URL=<production read connection> npx tsx scripts/export-v1-policies.ts --out <file outside git>`. It is read-only and prints a summary per policy. The file holds policy rules, so do not commit it. Export every v1 policy from the production database: its id, version, status and the capability it serves. Record counts. This is the first owner-visible output.
2. **Write the mapping rules.** For each v1 construct, write the v2 equivalent or record that there is none. Keep it in this document, with one row per construct.
3. **Convert by hand first, for each production policy.** A person writes the v2 document and records what each rule's tier and each signal's provenance were chosen for, and why.
4. **Shadow-run v2 beside v1.** With `PARMANA_POLICY_V2_DECISIONS=true` on a non-production environment, send the same requests to both engines and record each outcome. Any disagreement is investigated before the next step. Record the run in `docs/ASSURANCE_RESULTS.md`.
5. **Owner decision to switch.** Record the switch as a D-entry, per capability, with the shadow-run results. This is the approval D31 requires.
6. **Switch capability by capability.** Turn v2 on for one capability, watch it, then the next. v1 stays in place for the others.
7. **Remove v1 only when every capability has switched and the owner has approved removal.** Removal is a separate decision and a separate change.

## What this plan does not do

- It does not convert any policy. The older-shape example files are not converted here.
- It does not change the v1 engine or its callers.
- It does not decide tiers, provenance or thresholds for any production policy. Those are the owner's and the policy owners' decisions.

## Open items

1. Export the production v1 inventory (step 1). This needs production database access.
2. Decide who writes and checks the v2 mapping for each production policy (step 3).
3. Owner decision on the switch order and the shadow-run environment (steps 4 to 6).
4. Done: the unused `policy.json` copies under `examples/scenarios/` were removed, since their scripts read `fixtures/policies`.
