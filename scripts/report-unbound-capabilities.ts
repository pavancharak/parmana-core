/**
 * Phase 1 of the capability binding fix (AC-16). Prints each capability the server knows about
 * and whether it has a policy binding. Reporting only: it exits 0 whatever it finds.
 *
 * Capabilities come from the built-in parameter schemas that startServer supplies and from the
 * canonical binding table. External connector registrations are read from the database and are
 * not included here; they are covered once enforcement is decided.
 */
import { PAYMENTS_REFUND_CAPABILITY } from "@parmana/sdk";
import {
  CANONICAL_CAPABILITY_POLICY_BINDINGS,
  findUnboundCapabilities,
} from "@parmana/capability-registry";

const known = [
  PAYMENTS_REFUND_CAPABILITY,
  ...CANONICAL_CAPABILITY_POLICY_BINDINGS.keys(),
];

const unbound = await findUnboundCapabilities(
  known,
  CANONICAL_CAPABILITY_POLICY_BINDINGS,
  async () => undefined,
);

console.log(`Known capabilities: ${[...new Set(known)].length}`);
for (const capability of [...new Set(known)].sort()) {
  const status = unbound.includes(capability)
    ? "UNBOUND (no approval-gated policy)"
    : "bound";
  console.log(`  ${capability}: ${status}`);
}
console.log(`Unbound: ${unbound.length}`);
