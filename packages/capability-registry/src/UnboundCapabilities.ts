/**
 * Phase 1 of the capability binding fix (AC-16). Lists the capabilities that have no policy
 * binding, so the gap is visible before any enforcement changes behaviour. Reporting only: nothing
 * here refuses a request.
 */
export async function findUnboundCapabilities(
  capabilities: readonly string[],
  canonical: ReadonlyMap<string, unknown>,
  externalPolicyFor: (capability: string) => Promise<string | undefined>,
): Promise<string[]> {
  const unbound: string[] = [];
  for (const capability of [...new Set(capabilities)].sort()) {
    if (canonical.has(capability)) continue;
    if ((await externalPolicyFor(capability)) !== undefined) continue;
    unbound.push(capability);
  }
  return unbound;
}
