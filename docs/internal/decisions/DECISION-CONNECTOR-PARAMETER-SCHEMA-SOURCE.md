# Decision: where the server gets connector parameter schemas

- **Reference:** ACC-D3
- **Source:** ACC-D2 (per-capability parameter schemas, owner approved the design); AC-05 in `docs/ACCEPTANCE_CRITERIA.md`; ADR-0013 (generic external connectors); `packages/shared/src/domain/external-connector.ts`
- **Date recorded:** 2026-12-22
- **Owner:** Pavan Charak
- **Status:** Accepted by the owner, 2026-12-22. Implemented in part: see the implementation record below.

## Implementation record

- External registrations: `parameterSchema` on the registration and the change (`packages/shared/src/domain/external-connector.ts`). Proposed with the endpoint, and checked by `parseParameterSchema` in `packages/api/src/routes/external-connectors.ts`. If `allowedParameters` is omitted it is derived from the schema's fields; if both are given they must match exactly. A revoke may not carry a schema.
- Storage: migration `20261222120000_add_parameter_schema_to_external_connectors.sql` adds a nullable JSONB column to `external_connector_changes` and `external_connectors`. The in-memory and Postgres repositories store and return it. Tests: `postgres-external-connector-repository.integration.test.ts` (live, passed) and `external-connectors-governance.integration.test.ts` (in memory, passed).
- Lookup: `createParameterSchemaLookup` (`packages/api/src/bootstrap/createParameterSchemaLookup.ts`). A built-in capability takes its schema from the map passed in at bootstrap; any other takes the active registration's schema. `POST /execute` calls it per request, so a schema applies without a deploy. Tests: `createParameterSchemaLookup.test.ts` (5 passed).
- Built-in map wired: `startServer` passes `payments:refund` with `PAYMENTS_REFUND_PARAMETER_SCHEMA` from `@parmana/sdk` (6.0.5, in the workspace). `packages/api` now depends on `@parmana/sdk` at runtime; its old 1.1.1 devDependency pin was dropped, and the matching `externalPins` entry was removed from the release manifest. Tests: `refundParameterSchema.test.ts` (10 passed), the API and architecture suites (216 files passed).
- Not yet done: no end-to-end `POST /execute` test for `payments:refund`; the 6.0.5 release must be published before a clean npm install of `packages/api` resolves; the `payments:refund` vs `razorpay:refund` name is still open in the security review docs.
- **Blocked: wiring the Razorpay schema into the bootstrap map.** ACC-D3 assumed parmana-core could import the schema from the connector package. It cannot: `parmana-connectors` is `private: true` and is not published, and nothing in parmana-core depends on it. The connectors repo consumes `@parmana/sdk` from npm, so the published packages are the only shared code. Options for the owner: (A, recommended) move the Razorpay parameter schema into a published `@parmana` package that both repositories already depend on, so one source serves both; (B) make `parmana-connectors` a git dependency of parmana-core, which needs CI access to a private repository; (C) copy the schema into parmana-core with a drift test, which keeps two copies. The capability name is also open: the connector registers `payments:refund`.
- Bundled migration script `scripts/apply-all-migrations.sql` regenerated; `migration-bundle-up-to-date` passes.

## Question

The schema check on `POST /execute` (ACC-D2 step 2) takes its schemas from `createApp({ parameterSchemas })`, a static map set at startup. Nothing loads connector schemas into it, so the running server does not apply the Razorpay schema (`payments:refund`, in `parmana-connectors`). How should the server get each capability's schema?

Two kinds of connector reach the server:

- **External connectors** (ADR-0013): a capability bound to an operator's HTTPS endpoint. They are registered through maker-checker, with no deploy, and change without one.
- **Built-in connectors**: code in a connector package, such as the Razorpay connector. Changing them needs a deploy.

## Options considered

1. **Carry the schema on the external connector registration.** Add an optional `parameterSchema` beside `allowedParameters` on `ExternalConnectorRegistration` and `ExternalConnectorChange`. It is proposed and approved in the same maker-checker change as the endpoint. The execute route looks up the active registration for the capability on each request.
2. **Ship built-in schemas in code.** The server bootstrap takes a map from each built-in connector package, for example `RAZORPAY_PARAMETER_SCHEMAS`. A schema change is a code change, reviewed by pull request and released with the connector.
3. **A separate schema registry with its own governance.** Rejected. It is a second source of truth for what a capability accepts, and it can drift from the endpoint that receives the request.

## Recommendation

Use options 1 and 2 together, behind one lookup. Replace the static map with a function `parameterSchemaFor(capability)` that:

- returns the built-in schema for a capability in a built-in namespace, from the map passed at bootstrap;
- otherwise returns the `parameterSchema` of the active external registration for that capability, or nothing.

Reasons:

- An external connector's schema is governed like its endpoint, so it can change only through the two-person change that already governs it. A change cannot widen what is accepted without a second person approving it.
- A built-in connector's schema ships with its code, so it is reviewed where the connector is reviewed.
- Both paths feed the same validator, so there is one check.
- The registration already states which parameter names are forwarded (`allowedParameters`). A schema is a stricter form of the same list.

Migration:

- `allowedParameters` stays in place. Its names must match the schema's field names when a schema is present; the change is refused otherwise. Remove the duplicate list in a later release.
- A registration with no schema is not checked, as today (opt-in).

## Owner decision

Accepted. The owner approved all three recommendations:

1. A schema change on an external connector needs the same two-person approval as its endpoint.
2. Built-in connector schemas are passed in at bootstrap from the connector package. `parmana-core` imports the schema only, not the connector code.
3. When both are present, `allowedParameters` must match the schema's field names.

## Effect on the documents

| Document                            | Change                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------ |
| `docs/ACCEPTANCE_CRITERIA.md` AC-05 | Stays Partial until the owner decides and the lookup is wired and tested end to end. |
| ADR-0013 (external connectors)      | Would gain `parameterSchema` on the registration, if the owner accepts option 1.     |

## Not changed by this decision

- The validator in `@parmana/capability-registry` and its rules.
- The `PARAMETER_INVALID` response and its audit record.
- The two-person rule for connector changes, and the step-up signature.
- Policy validation, signal binding, approvals and hash binding.
- The phase exit criteria and acceptance principles in `docs/ASSURANCE_TESTING_PLAN.md`.
