import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { CANONICAL_CAPABILITY_POLICY_BINDINGS } from "@parmana/capability-registry";

/**
 * AC-16. Every capability on the authoritative list is bound to a policy whose approval tier
 * needs a signed approval, has an amount threshold, and refuses anything else by default. A
 * new binding without these fails here, not at review time. The exemption list is empty; an
 * entry needs a reviewed reason.
 */

const APPROVAL_TIER_EXEMPT: ReadonlyMap<string, string> = new Map();

const REPO_ROOT = join(__dirname, "..", "..", "..", "..", "..");

interface Condition {
  readonly fact?: string;
  readonly operator?: string;
  readonly all?: readonly Condition[];
  readonly always?: boolean;
}

interface Rule {
  readonly condition: Condition;
  readonly outcome: { readonly action: string };
}

function flatten(condition: Condition): Condition[] {
  return condition.all ? condition.all.flatMap(flatten) : [condition];
}

/** Returns the problems with a policy's approval tier. An empty list means it is guarded. */
export function approvalTierProblems(policy: {
  rules: readonly Rule[];
}): string[] {
  const problems: string[] = [];
  const rules = policy.rules;

  const hasSignedApprovalTier = rules.some(
    (rule) =>
      rule.outcome.action === "approve" &&
      flatten(rule.condition).some(
        (c) => c.fact === "signedApproval" && c.operator === "is_true",
      ),
  );
  if (!hasSignedApprovalTier) {
    problems.push(
      "no approve rule requires a signed approval (signedApproval is_true)",
    );
  }

  const hasThreshold = rules.some((rule) =>
    flatten(rule.condition).some(
      (c) =>
        c.fact === "amount" &&
        ["gt", "gte", "lt", "lte"].includes(c.operator ?? ""),
    ),
  );
  if (!hasThreshold) {
    problems.push("no amount threshold rule (amount gt/gte/lt/lte)");
  }

  const last = rules[rules.length - 1];
  const defaultRefuses =
    last !== undefined &&
    last.condition.always === true &&
    last.outcome.action === "reject";
  if (!defaultRefuses) {
    problems.push("the last rule is not an always-reject fallback");
  }

  return problems;
}

function loadPolicy(name: string, version: string): { rules: Rule[] } {
  const file = join(REPO_ROOT, "policies", name, version, "policy.json");
  return JSON.parse(readFileSync(file, "utf8"));
}

describe("approval tier guard (AC-16)", () => {
  it("every bound capability's policy has a guarded approval tier", () => {
    const failures: string[] = [];

    for (const [capability, ref] of CANONICAL_CAPABILITY_POLICY_BINDINGS) {
      if (APPROVAL_TIER_EXEMPT.has(capability)) {
        continue;
      }
      const problems = approvalTierProblems(loadPolicy(ref.name, ref.version));
      for (const problem of problems) {
        failures.push(`${capability} (${ref.name} ${ref.version}): ${problem}`);
      }
    }

    expect(failures).toEqual([]);
  });

  it("the exemption list is empty, so no protected action is excused", () => {
    expect(APPROVAL_TIER_EXEMPT.size).toBe(0);
  });

  it("the checker fails a policy that approves without a signed approval, and passes the refund policy", () => {
    const unguarded = {
      rules: [{ condition: { always: true }, outcome: { action: "approve" } }],
    } as { rules: Rule[] };

    const problems = approvalTierProblems(unguarded);
    expect(problems).toContain(
      "no approve rule requires a signed approval (signedApproval is_true)",
    );
    expect(problems).toContain(
      "no amount threshold rule (amount gt/gte/lt/lte)",
    );

    expect(
      approvalTierProblems(loadPolicy("refund-authorization", "2.0.0")),
    ).toEqual([]);
  });
});
