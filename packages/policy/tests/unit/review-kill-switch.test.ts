import { describe, expect, it } from "vitest";

import { ReviewQueue } from "../../src/v2/review.js";

const NOW = new Date("2026-12-17T10:00:00.000Z");
const CAP = "payments:refund";

function openItem(reviews: ReviewQueue, target: string) {
  return reviews.open({
    decisionRecord: { recordId: `ev-${target}`, hash: "0".repeat(64) },
    capability: CAP,
    target,
    requester: "agent-7",
    decisionRef: {
      policyHash: "a".repeat(64),
      matchedRuleId: "review-high-risk-score",
    },
    reason: "High risk.",
    view: {
      capability: CAP,
      target,
      values: {
        amount: {
          value: 9000,
          provenance: "sourced",
          source: "ledger",
          claim: "9000",
        },
      },
      missing: [],
      callerReason: "Refund requested.",
    },
    highValue: false,
    amount: 9000,
    windowBusinessDays: 1,
  });
}

describe("review queue on a kill switch trip (ADR-0017)", () => {
  it("expires every open review, so none can be decided after a reset", () => {
    const reviews = new ReviewQueue(() => NOW);
    const a = openItem(reviews, "INV-1");
    const b = openItem(reviews, "INV-2");

    const closed = reviews.expireOpen("the operator kill switch was tripped");

    expect(closed.map((r) => r.reviewId).sort()).toEqual([a.id, b.id].sort());
    expect(closed.every((r) => r.outcome === "EXPIRED")).toBe(true);
    expect(reviews.get(a.id)?.status).toBe("expired");
    expect(reviews.get(b.id)?.status).toBe("expired");
    expect(
      reviews
        .auditLog()
        .some((e) => e.event === "review.closed_by_kill_switch"),
    ).toBe(true);
  });

  it("is a no-op when nothing is open, so a second trip closes nothing twice", () => {
    const reviews = new ReviewQueue(() => NOW);
    openItem(reviews, "INV-1");
    reviews.expireOpen("first trip");

    expect(reviews.expireOpen("second trip")).toEqual([]);
  });
});
