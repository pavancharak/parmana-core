import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { buildGovernanceAppOptions } from "../../src/governance/governanceAppOptions.js";

/**
 * Both entry points must build governance options through the shared builder.
 * A hand-wired call here is how the person index went missing on Vercel
 * (PR #1120), so this test fails the build if one returns.
 */
const repoRoot = new URL("../../../../", import.meta.url);
const entryPoints = ["packages/api/src/startServer.ts", "api/index.ts"];
const handWiredCalls = [
  "createPolicyChangeStepUpVerifier(",
  "createPolicyChangeApprovalService(",
  "parsePolicyChangeCheckers(",
  "buildCallerPersonIndex(",
];

describe("composition root", () => {
  for (const entry of entryPoints) {
    it(`${entry} uses the shared governance builder`, () => {
      const source = readFileSync(new URL(entry, repoRoot), "utf8");
      expect(source).toContain("buildGovernanceAppOptions(");
    });

    it(`${entry} does not wire governance options by hand`, () => {
      const source = readFileSync(new URL(entry, repoRoot), "utf8");
      for (const call of handWiredCalls) {
        expect(source.includes(call), `${entry} calls ${call}`).toBe(false);
      }
    });
  }

  it("omits the step-up verifier and approval service when caller auth is disabled", () => {
    const options = buildGovernanceAppOptions({
      callerAuthDisabled: true,
      checkersVariable: undefined,
      keys: [],
    });
    expect(options.stepUpVerifier).toBeUndefined();
    expect(options.policyChangeApprovalService).toBeUndefined();
    expect(options.callerPersonIndex).toBeDefined();
    expect(options.policyChangeCheckers).toBeDefined();
  });
});
