# Decision: where the server gets connector parameter schemas

- **Reference:** ACC-D3
- **Source:** ACC-D2 (per-capability parameter schemas, owner approved the design); AC-05 in `docs/ACCEPTANCE_CRITERIA.md`; ADR-0013 (generic external connectors); `packages/shared/src/domain/external-connector.ts`
- **Date recorded:** 2026-12-22
- **Owner:** Pavan Charak
- **Status:** Proposed. Pending owner decision.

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

Pending. The owner is asked to decide:

1. Whether a schema change on an external connector needs the same two-person approval as the endpoint. Recommended: yes.
2. Whether built-in connector schemas are passed in at bootstrap from the connector package. Recommended: yes. That makes `parmana-core` depend on the connector package for the schema only, not the connector code.
3. Whether `allowedParameters` must match the schema's fields when both are present. Recommended: yes.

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
