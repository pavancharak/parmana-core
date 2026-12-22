import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { PolicyEngine } from "../../src/PolicyEngine.js";
import { PolicyValidationError } from "../../src/errors/PolicyValidationError.js";
import { PolicyValidator } from "../../src/PolicyValidator.js";
import { PolicyOutcome } from "../../src/types/PolicyOutcome.js";
import type { Policy } from "../../src/types/Policy.js";

/**
 * Reference refund authorization policy (acceptance criteria TC-01..TC-05).
 * Tier 1 is automatic up to 5000; tier 2 needs a signed approval; above
 * 50000 is refused. Signals here are the already-verified values the runtime
 * would pass after the eligibility source and approval checks.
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
      "1.0.0",
      "policy.json",
    ),
    "utf8",
  ),
) as Policy;

const engine = new PolicyEngine();

function decide(amount: number, eligible: boolean, signedApproval = false) {
  return engine.evaluate(policy, { amount, eligible, signedApproval });
}

describe("refund-authorization reference policy", () => {
  it("loads under the validator", () => {
    expect(() => new PolicyValidator().validate(policy)).not.toThrow();
  });

  it("TC-01: 2000 refund is approved automatically", () => {
    expect(decide(2000, true).outcome).toBe(PolicyOutcome.APPROVE);
  });

  it("TC-02: 5000 refund (the threshold itself) is approved automatically", () => {
    expect(decide(5000, true).outcome).toBe(PolicyOutcome.APPROVE);
  });

  it("TC-03: 7000 refund without approval is refused as approval required", () => {
    const decision = decide(7000, true, false);
    expect(decision.outcome).toBe(PolicyOutcome.REJECT);
    expect(decision.reason).toMatch(/Approval required/);
  });

  it("TC-03b: 7000 refund with a signed approval is approved", () => {
    expect(decide(7000, true, true).outcome).toBe(PolicyOutcome.APPROVE);
  });

  it("TC-04: 7000 refund without approval is denied", () => {
    expect(decide(7000, true, false).outcome).toBe(PolicyOutcome.REJECT);
  });

  it("TC-05: 50001 refund is denied even with an approval", () => {
    const decision = decide(50001, true, true);
    expect(decision.outcome).toBe(PolicyOutcome.REJECT);
    expect(decision.reason).toMatch(/above the maximum/);
  });

  it("refuses when the payment source says the payment is not refundable", () => {
    expect(decide(2000, false).outcome).toBe(PolicyOutcome.REJECT);
  });
});

describe("automatic threshold validation", () => {
  function withRule(
    condition: unknown,
    automatic: { fact: string; maxValue: number } | null = {
      fact: "amount",
      maxValue: 5000,
    },
  ): Policy {
    return {
      policyId: "p",
      policyVersion: "1.0.0",
      schemaVersion: "1.0.0",
      boundSignals: { amount: "parameters.amount" },
      unboundSignalReasons: { eligible: "Checked elsewhere." },
      ...(automatic === null ? {} : { automaticApproval: automatic }),
      rules: [
        {
          id: "auto",
          condition: condition as never,
          outcome: { action: "approve", reason: "Approved." },
        },
      ],
    };
  }

  it("accepts an approve rule gated by lte on a bound fact", () => {
    const p = withRule({
      all: [
        { fact: "eligible", operator: "is_true" },
        { fact: "amount", operator: "lte", value: 5000 },
      ],
    });
    expect(() => new PolicyValidator().validate(p)).not.toThrow();
  });

  it("refuses a threshold on a fact that is not bound", () => {
    const p = withRule({
      all: [{ fact: "eligible", operator: "lte", value: 5000 }],
    });
    expect(() => new PolicyValidator().validate(p)).toThrow(
      PolicyValidationError,
    );
  });

  it.each([0, -1, Number.NaN, "5000"])("refuses a threshold of %p", (value) => {
    const p = withRule({
      all: [{ fact: "amount", operator: "lte", value }],
    });
    expect(() => new PolicyValidator().validate(p)).toThrow(
      /approves without a signed human approval/,
    );
  });

  it("refuses an automatic threshold in a policy that does not declare one", () => {
    const p = withRule(
      { all: [{ fact: "amount", operator: "lte", value: 5000 }] },
      null,
    );
    expect(() => new PolicyValidator().validate(p)).toThrow(
      /approves without a signed human approval/,
    );
  });

  it("refuses a threshold above the declared maxValue", () => {
    const p = withRule({
      all: [{ fact: "amount", operator: "lte", value: 6000 }],
    });
    expect(() => new PolicyValidator().validate(p)).toThrow(
      /approves without a signed human approval/,
    );
  });

  it("refuses a declared automaticApproval on a fact that is not bound", () => {
    const p = withRule(
      { all: [{ fact: "eligible", operator: "lte", value: 5 }] },
      { fact: "eligible", maxValue: 5 },
    );
    expect(() => new PolicyValidator().validate(p)).toThrow(
      /must be a bound signal/,
    );
  });

  it("refuses a declared automaticApproval with a non-positive maxValue", () => {
    const p = withRule(
      { all: [{ fact: "amount", operator: "lte", value: 5 }] },
      { fact: "amount", maxValue: 0 },
    );
    expect(() => new PolicyValidator().validate(p)).toThrow(
      /maxValue must be a finite positive number/,
    );
  });

  it("refuses an approve rule with no gate at all", () => {
    const p = withRule({
      all: [{ fact: "eligible", operator: "is_true" }],
    });
    expect(() => new PolicyValidator().validate(p)).toThrow(
      /approves without a signed human approval/,
    );
  });
});
