/**
 * Connectors that have no external effect, so they can never leave an
 * execution in flight and need no outcome resolver. Keyed by connector id,
 * each with the reason. An entry here is a deliberate decision, reviewed like
 * any other change to this map.
 */
export const NO_EXTERNAL_EFFECT_CONNECTORS: ReadonlyMap<string, string> =
  new Map([
    [
      "test-fixture",
      "Local-mode in-process mock with no external effect, so it cannot " +
        "leave an execution in flight.",
    ],
  ]);

/**
 * The subset of GatewayConnectorRegistration this assertion needs.
 */
export interface OutcomeSettledConnectorRegistration {
  readonly connectorIdentity: {
    readonly connectorId: string;
  };
}

/**
 * Fail-closed startup guardrail (the outcome counterpart of
 * assertConnectorCapabilitiesBound): every statically registered connector
 * must either have an outcome resolver, so the reconciler can settle an
 * execution it could not confirm, or be listed in
 * NO_EXTERNAL_EFFECT_CONNECTORS with a reason.
 *
 * Why this exists: a connector with an external effect that cannot be queried
 * leaves its in-flight executions for a person to check. A connector added
 * without a resolver would do that silently. This makes the omission a startup
 * failure instead.
 *
 * Scope: this covers the statically registered connectors. External
 * connectors (ADR-0013) are built per active registration from the database
 * and are not enumerable at startup, so they are not covered here.
 */
export function assertConnectorOutcomesSettled(
  registrations: readonly OutcomeSettledConnectorRegistration[],
  resolverConnectorIds: Iterable<string>,
  exemptions: ReadonlyMap<string, string> = NO_EXTERNAL_EFFECT_CONNECTORS,
): void {
  const resolvers = new Set(resolverConnectorIds);

  for (const registration of registrations) {
    const { connectorId } = registration.connectorIdentity;

    if (resolvers.has(connectorId)) {
      continue;
    }

    const exemptionReason = exemptions.get(connectorId);

    if (exemptionReason !== undefined) {
      console.warn({
        event: "connector_outcome_resolver_exempt",
        connectorId,
        reason: exemptionReason,
      });
      continue;
    }

    throw new Error(
      `Connector "${connectorId}" is registered but has no outcome resolver ` +
        "and is not on the NO_EXTERNAL_EFFECT_CONNECTORS allowlist. If it " +
        "can leave an execution in flight, its in-flight executions cannot be " +
        "settled automatically.\n\n" +
        "Add one of:\n" +
        "  1. A StuckOutcomeResolver for it in createOutcomeResolvers() " +
        "(packages/api/src/bootstrap/createOutcomeResolvers.ts), keyed by " +
        "its connector id.\n" +
        "  2. An entry in NO_EXTERNAL_EFFECT_CONNECTORS " +
        "(packages/api/src/bootstrap/assertConnectorOutcomesSettled.ts) " +
        "with a documented reason, if it has no external effect.",
    );
  }
}
