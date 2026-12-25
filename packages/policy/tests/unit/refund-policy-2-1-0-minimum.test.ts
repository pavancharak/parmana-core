import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { PolicyEngine } from "../../src/PolicyEngine.js";
import { PolicyValidator } from "../../src/PolicyValidator.js";
import type { Policy } from "../../src/types/Policy.js";

/**
 * Refund policy 2.1.0 adds a minimum amount of 1. It is a draft: the live
 * capability is still bound to 2.0.0 until the owner decides to rebind it.
 * Whole-unit checks are not in this version; the engine has no whole-number
 * operator. See docs/dev/G1_AUTHORITY_MATRIX.md.
 */
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..", "..");
const policy = JSON.parse(
  readFileSync(
    join(
      repoRoot,
      "fixtures",
      "proposed",
      "refund-authorization",
      "2.1.0",
      "policy.json",
    ),
    "utf8",
  ),
) as Policy;

const engine = new PolicyEngine();
const signals = (amount: number) => ({
  amount,
  eligible: true,
  signedApproval: true,
});

describe("refund policy 2.1.0 minimum amount", () => {
  it("is a valid policy", () => {
    expect(() => new PolicyValidator().validate(policy)).not.toThrow();
  });

  it.each([0, -5, 0.5])("refuses an amount of %s", (amount) => {
    expect(engine.evaluate(policy, signals(amount)).outcome).toBe("REJECT");
  });

  it.each([1, 100, 50000])(
    "approves an amount of %s with a signed approval",
    (amount) => {
      expect(engine.evaluate(policy, signals(amount)).outcome).toBe("APPROVE");
    },
  );

  it("still refuses above the maximum", () => {
    expect(engine.evaluate(policy, signals(50001)).outcome).toBe("REJECT");
  });

  it.todo(
    "refuses a fractional amount such as 1.5 (needs a whole-number check in the engine)",
  );
});
