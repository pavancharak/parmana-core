import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { PolicyEngine } from "../../src/PolicyEngine.js";
import type { Policy } from "../../src/types/Policy.js";

/**
 * G-1, missing and wrong-type facts for refund policy 2.0.0. The policy must
 * refuse, not approve, when a fact it depends on is absent or has the wrong
 * type. Amount edge cases (zero, negative, fractional) are pending: see
 * docs/dev/G1_AUTHORITY_MATRIX.md.
 */
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..", "..");
const policy = JSON.parse(
  readFileSync(
    join(repoRoot, "policies", "refund-authorization", "2.0.0", "policy.json"),
    "utf8",
  ),
) as Policy;

const engine = new PolicyEngine();

const valid = { amount: 100, eligible: true, signedApproval: true };

describe("refund policy 2.0.0 missing and wrong-type facts (G-1)", () => {
  it("refuses when eligible is not sent", () => {
    const { eligible: _omit, ...rest } = valid;
    expect(engine.evaluate(policy, rest).outcome).toBe("REJECT");
  });

  it("refuses when signedApproval is not sent", () => {
    const { signedApproval: _omit, ...rest } = valid;
    expect(engine.evaluate(policy, rest).outcome).toBe("REJECT");
  });

  it("refuses when amount is not sent", () => {
    const { amount: _omit, ...rest } = valid;
    expect(engine.evaluate(policy, rest).outcome).toBe("REJECT");
  });

  it("refuses when no signals are sent at all", () => {
    expect(engine.evaluate(policy, {}).outcome).toBe("REJECT");
  });

  it.each([
    ["eligible is null", { ...valid, eligible: null }],
    ["eligible is the string 'true'", { ...valid, eligible: "true" }],
    [
      "signedApproval is the string 'true'",
      { ...valid, signedApproval: "true" },
    ],
    ["amount is the string '100'", { ...valid, amount: "100" }],
    ["amount is NaN", { ...valid, amount: Number.NaN }],
  ])("refuses when %s", (_name, signals) => {
    expect(engine.evaluate(policy, signals).outcome).toBe("REJECT");
  });

  // Pending: the policy has no lower bound on amount, so these currently
  // reach APPROVE with a signed approval. Owner decision needed on the rule.
  it.todo(
    "refuses an amount of zero (pending owner decision on a lower bound)",
  );
  it.todo(
    "refuses a negative amount (pending owner decision on a lower bound)",
  );
  it.todo(
    "refuses a fractional amount (pending owner decision on whole units)",
  );
});
