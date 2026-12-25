import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { PolicyEngine } from "../../src/PolicyEngine.js";
import type { Policy } from "../../src/types/Policy.js";

/**
 * G-1 authority matrix for refund policy 2.0.0. Every combination of amount,
 * payment eligibility and signed approval must give the decision the rule
 * order predicts. See docs/dev/G1_AUTHORITY_MATRIX.md.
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

type Row = [
  amount: number,
  eligible: boolean,
  signedApproval: boolean,
  outcome: "APPROVE" | "REJECT",
  ruleReason: string,
];

const NOT_ELIGIBLE = "does not confirm the payment is refundable";
const ABOVE_MAX = "is above the maximum refund of 50000";
const APPROVAL_REQUIRED = "No signed approval covers this refund";
const TIER_2 = "Tier 2";

const matrix: Row[] = [
  [100, true, false, "REJECT", APPROVAL_REQUIRED],
  [100, true, true, "APPROVE", TIER_2],
  [100, false, false, "REJECT", NOT_ELIGIBLE],
  [100, false, true, "REJECT", NOT_ELIGIBLE],
  [5000, true, false, "REJECT", APPROVAL_REQUIRED],
  [5000, true, true, "APPROVE", TIER_2],
  [5000, false, false, "REJECT", NOT_ELIGIBLE],
  [5000, false, true, "REJECT", NOT_ELIGIBLE],
  [50000, true, false, "REJECT", APPROVAL_REQUIRED],
  [50000, true, true, "APPROVE", TIER_2],
  [50000, false, false, "REJECT", NOT_ELIGIBLE],
  [50000, false, true, "REJECT", NOT_ELIGIBLE],
  [50001, true, false, "REJECT", ABOVE_MAX],
  [50001, true, true, "REJECT", ABOVE_MAX],
  [50001, false, false, "REJECT", NOT_ELIGIBLE],
  [50001, false, true, "REJECT", NOT_ELIGIBLE],
];

describe("refund policy 2.0.0 authority matrix (G-1)", () => {
  it.each(matrix)(
    "amount %i, eligible %s, signedApproval %s gives %s",
    (amount, eligible, signedApproval, outcome, reason) => {
      const decision = engine.evaluate(policy, {
        amount,
        eligible,
        signedApproval,
      }) as {
        outcome: string;
        reason?: string;
      };
      const expected = outcome === "APPROVE" ? "APPROVE" : "REJECT";
      expect(decision.outcome).toBe(expected);
      expect(decision.reason ?? "").toContain(reason);
    },
  );
});
