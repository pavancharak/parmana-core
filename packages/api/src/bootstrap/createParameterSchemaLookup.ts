import type { ParameterSchema } from "@parmana/capability-registry";
import type { ExternalConnectorRepository } from "@parmana/shared";

import type { ParameterSchemaLookup } from "../routes/execute.js";

/**
 * The parameter schema for a capability (ACC-D3). A built-in capability's schema comes from the map
 * passed in at bootstrap, which the connector package supplies. Any other capability takes the
 * schema of its active external registration, if that registration declares one. Built-in
 * namespaces cannot be registered externally, so the two sources never overlap.
 */
export function createParameterSchemaLookup(
  builtIn: Readonly<Record<string, ParameterSchema>>,
  externalConnectors: ExternalConnectorRepository,
): ParameterSchemaLookup {
  return async (capability) => {
    if (Object.prototype.hasOwnProperty.call(builtIn, capability)) {
      return builtIn[capability];
    }

    const active = await externalConnectors.findActive(capability);
    return active?.parameterSchema;
  };
}
