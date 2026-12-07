import type { StuckOutcomeResolver } from "@parmana/execution-gateway";

/**
 * The outcome resolvers the reconciler uses, keyed by connector id (G-125
 * Part 3).
 *
 * Empty on purpose. A resolver may only be registered once its provider can
 * be queried for the outcome of an authorization, and it must return
 * "unresolved" rather than guess. Until a connector has one, every stuck
 * execution it ran is reported for a person to check, and nothing is settled
 * automatically.
 *
 * To add one: implement StuckOutcomeResolver for the connector, and add it to
 * this map under the same connector id the route returns.
 */
export function createOutcomeResolvers(): ReadonlyMap<
  string,
  StuckOutcomeResolver
> {
  return new Map<string, StuckOutcomeResolver>();
}
