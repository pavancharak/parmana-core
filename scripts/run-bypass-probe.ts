/**
 * Runs the no-bypass probe once (RFC-0024 decision 6, gap G-146). See operator runbook BYPASS-PROBE (private repository).
 *
 *   BYPASS_PROBE_TARGET_URL=https://... BYPASS_PROBE_SIGNING_KEY_PEM="$(cat key.pem)" npx tsx scripts/run-bypass-probe.ts
 *
 * Exit codes: 0 nothing configured on a manual run, or the route refused the request. 1 a configuration error, a
 * scheduled run with no route configured (it probed nothing, so it must not look healthy), or the probe could not
 * verify protection. 2 the route accepted a request with no approval (a bypass).
 */

import { runBypassProbeFromEnv } from "../packages/api/src/inbound/bypassProbeFromEnv.js";

const result = await runBypassProbeFromEnv(process.env);

if (result.kind === "not-configured") {
  console.log(result.message);
  // GITHUB_EVENT_NAME is set by GitHub Actions. A scheduled run that probes nothing is a failure: the
  // schedule exists to prove protection, so an empty run must not show as a passing check.
  if (process.env.GITHUB_EVENT_NAME === "schedule") {
    console.error(
      "bypass probe: this scheduled run probed nothing. Set BYPASS_PROBE_TARGET_URL and BYPASS_PROBE_SIGNING_KEY_PEM.",
    );
    process.exit(1);
  }
  process.exit(0);
}

if (result.kind === "config-error") {
  console.error(`bypass probe: ${result.message}`);
  process.exit(1);
}

console.log(JSON.stringify(result.record, null, 2));

if (result.bypass) {
  console.error(
    `BYPASS: ${result.record.targetName} accepted a request with no approval. Protection failed.`,
  );
  process.exit(2);
}

process.exit(result.record.outcome === "refused" ? 0 : 1);
