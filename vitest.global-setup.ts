import { execSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";

/**
 * Runs before every vitest run, not only through `npm test`.
 *
 * 1. The dist freshness check. Cross-package tests import workspace packages
 *    through dist/, so a stale build runs old code and can pass when the
 *    source would fail.
 * 2. ML-DSA-65 must be available. The repository requires Node 24 (.nvmrc,
 *    engines) with OpenSSL 3.5. A runner without it would silently skip every
 *    hybrid and post-quantum suite, so the run fails here instead, everywhere,
 *    not only on CI. The one exception is a local developer who sets
 *    PARMANA_ALLOW_ML_DSA_SKIP=1. CI never sets it, and the run refuses it
 *    when CI=true.
 */
export default function setup(): void {
  execSync("npx --no-install tsx scripts/check-dist-fresh.ts", {
    stdio: "inherit",
  });

  try {
    generateKeyPairSync("ml-dsa-65");
  } catch (error) {
    const optOut = process.env["PARMANA_ALLOW_ML_DSA_SKIP"] === "1";
    if (optOut && process.env["CI"] !== "true") {
      console.warn(
        "PARMANA_ALLOW_ML_DSA_SKIP=1: ML-DSA-65 suites will be skipped on this machine. CI runs them.",
      );
      return;
    }
    throw new Error(
      "ML-DSA-65 is not available on this Node/OpenSSL build. The repository requires Node 24 (see .nvmrc) with OpenSSL 3.5, so this run would skip the post-quantum suites. Switch to Node 24, or for a local run only, set PARMANA_ALLOW_ML_DSA_SKIP=1.",
      { cause: error },
    );
  }
}
