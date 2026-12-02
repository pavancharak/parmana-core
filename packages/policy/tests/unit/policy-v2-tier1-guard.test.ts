import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  validatePolicyV2,
  type ValidationRegister,
} from "../../src/v2/validatePolicyV2.js";

/**
 * Tier 1 (automatic approval) is off by default (check 21). It turns on only when the
 * operator passes allowTier1: true. See decisions D27 and D28.
 */

const register: ValidationRegister = {
  sources: {
    "example-ledger": {
      status: "trusted",
      signer: { kind: "system" },
      claims: { "action.permitted": "", "action.amount": "USD" },
    },
  },
};

function load(name: string): unknown {
  return JSON.parse(
    readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"),
  );
}

describe("policy v2 tier 1 guard", () => {
  it("refuses a policy with a tier1 rule when tier 1 is not enabled", () => {
    const result = validatePolicyV2(load("tiered-policy.json"), register);
    expect(result.ok).toBe(false);
    expect(result.errors.map((e) => e.check)).toContain(21);
  });

  it("accepts a policy with a tier1 rule once tier 1 is enabled", () => {
    const result = validatePolicyV2(load("tiered-policy.json"), register, {
      allowTier1: true,
    });
    expect(result.ok).toBe(true);
  });

  it("accepts a policy with no tier1 rule with tier 1 off", () => {
    const result = validatePolicyV2(load("tier2-only-policy.json"), register);
    expect(result.ok).toBe(true);
  });
});
