import { CANONICAL_CAPABILITY_POLICY_BINDINGS } from "@parmana/capability-registry";
import {
  PAYMENTS_REFUND_CAPABILITY,
  PAYMENTS_REFUND_PARAMETER_SCHEMA,
} from "@parmana/sdk";

import { INTENTIONALLY_UNBOUND_CAPABILITIES } from "./intentionallyUnboundCapabilities.js";

/**
 * The built-in capabilities with a parameter schema (ACC-D3). startServer passes this map to the
 * schema lookup, and the unbound-capability report reads the same map, so the two cannot drift.
 */
export const BUILT_IN_PARAMETER_SCHEMAS = Object.freeze({
  [PAYMENTS_REFUND_CAPABILITY]: PAYMENTS_REFUND_PARAMETER_SCHEMA,
});

/**
 * Every built-in capability the server knows about, sorted and without duplicates: the capabilities
 * with a parameter schema, plus every canonical policy binding. External registrations are read from
 * the database and are not in this list.
 */
export function knownBuiltInCapabilities(): string[] {
  return [
    ...new Set([
      ...Object.keys(BUILT_IN_PARAMETER_SCHEMAS),
      ...CANONICAL_CAPABILITY_POLICY_BINDINGS.keys(),
    ]),
  ].sort();
}

/**
 * Throws when a built-in capability has no policy binding and is not on the intentionally-unbound
 * allowlist. Called at startup, so an unbound built-in capability stops the process before it
 * serves a request.
 */
export function assertBuiltInCapabilitiesBound(
  capabilities: readonly string[],
  bindings: ReadonlyMap<string, unknown> = CANONICAL_CAPABILITY_POLICY_BINDINGS,
  allowlist: ReadonlyMap<string, string> = INTENTIONALLY_UNBOUND_CAPABILITIES,
): void {
  for (const capability of capabilities) {
    if (bindings.has(capability) || allowlist.has(capability)) {
      continue;
    }

    throw new Error(
      `Built-in capability "${capability}" has a parameter schema but no entry in ` +
        "CANONICAL_CAPABILITY_POLICY_BINDINGS, and is not on the intentionally-unbound allowlist. " +
        "Bind it to a policy, or record a reviewed reason on the allowlist.",
    );
  }
}
