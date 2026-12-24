/**
 * AC-16. Prints each built-in capability the server knows about and whether it has a policy
 * binding. Reporting only: it exits 0 whatever it finds.
 *
 * The list comes from the same module startServer uses (BUILT_IN_PARAMETER_SCHEMAS and the
 * canonical binding table), so the report cannot disagree with the startup check. External
 * connector registrations are read from the database and are not included here; they are bound
 * by construction, because a registration must name a policy.
 */
import {
  CANONICAL_CAPABILITY_POLICY_BINDINGS,
  findUnboundCapabilities,
} from "@parmana/capability-registry";

import { knownBuiltInCapabilities } from "../packages/api/src/bootstrap/builtInCapabilities.js";

const known = knownBuiltInCapabilities();

const unbound = await findUnboundCapabilities(
  known,
  CANONICAL_CAPABILITY_POLICY_BINDINGS,
  async () => undefined,
);

console.log(`Known built-in capabilities: ${known.length}`);
for (const capability of known) {
  const status = unbound.includes(capability)
    ? "UNBOUND (no approval-gated policy)"
    : "bound";
  console.log(`  ${capability}: ${status}`);
}
console.log(`Unbound: ${unbound.length}`);
