import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  validatePolicyV2,
  type ValidationRegister,
} from "../../src/v2/validatePolicyV2.js";

/**
 * Tier 1 (automatic approval) is enabled per action in the register, by the gate owner
 * (check 21). A policy cannot enable it for itself. See decisions D27 and D31.
 */

const sources = {
  "example-ledger": {
    status: "trusted" as const,
    signer: { kind: "system" as const },
    claims: { "action.permitted": "", "action.amount": "USD" },
  },
};

function load(name: string): unknown {
  return JSON.parse(
    readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"),
  );
}

describe("policy v2 tier 1 guard", () => {
  it("refuses a tier1 rule when the register does not enable tier 1 for the capability", () => {
    const register: ValidationRegister = { sources };
    const result = validatePolicyV2(load("tiered-policy.json"), register);
    expect(result.ok).toBe(false);
    expect(result.errors.map((e) => e.check)).toContain(21);
  });

  it("refuses a tier1 rule when the register enables tier 1 for a different capability", () => {
    const register: ValidationRegister = {
      sources,
      tier1Enabled: ["some:other-action"],
    };
    const result = validatePolicyV2(load("tiered-policy.json"), register);
    expect(result.errors.map((e) => e.check)).toContain(21);
  });

  it("accepts a tier1 rule when the register enables tier 1 for its capability", () => {
    const register: ValidationRegister = {
      sources,
      tier1Enabled: ["example:tiered"],
    };
    const result = validatePolicyV2(load("tiered-policy.json"), register);
    expect(result.ok).toBe(true);
  });

  it("accepts a policy with no tier1 rule when tier 1 is not enabled", () => {
    const register: ValidationRegister = { sources };
    const result = validatePolicyV2(load("tier2-only-policy.json"), register);
    expect(result.ok).toBe(true);
  });
});
