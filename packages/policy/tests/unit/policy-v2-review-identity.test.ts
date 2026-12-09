import { describe, expect, it } from "vitest";

import { reviewIdentity } from "../../src/v2/review.js";

const base = {
  capability: "erp:pay-invoice",
  target: "INV-1",
  values: { requestedAmount: { value: 9000, provenance: "untrusted" } },
  policyHash: "a".repeat(64),
  matchedRuleId: "review-high-value",
};

describe("reviewIdentity", () => {
  it("is the same for the same held action", () => {
    expect(reviewIdentity(base)).toBe(reviewIdentity({ ...base }));
  });

  it("does not depend on the order of the values", () => {
    const a = { ...base, values: { x: { value: 1 }, y: { value: 2 } } };
    const b = { ...base, values: { y: { value: 2 }, x: { value: 1 } } };
    expect(reviewIdentity(a)).toBe(reviewIdentity(b));
  });

  it("changes when the policy version changes, even with the same values", () => {
    expect(reviewIdentity({ ...base, policyHash: "b".repeat(64) })).not.toBe(
      reviewIdentity(base),
    );
  });

  it("changes when the rule that routed the decision changes", () => {
    expect(reviewIdentity({ ...base, matchedRuleId: "review-other" })).not.toBe(
      reviewIdentity(base),
    );
  });

  it("changes when the target or the values change", () => {
    expect(reviewIdentity({ ...base, target: "INV-2" })).not.toBe(
      reviewIdentity(base),
    );
    expect(
      reviewIdentity({
        ...base,
        values: { requestedAmount: { value: 9001, provenance: "untrusted" } },
      }),
    ).not.toBe(reviewIdentity(base));
  });

  it("is a 64-character hex digest", () => {
    expect(reviewIdentity(base)).toMatch(/^[0-9a-f]{64}$/);
  });
});
