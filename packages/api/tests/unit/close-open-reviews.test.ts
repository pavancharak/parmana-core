import { describe, expect, it } from "vitest";

import { policyV2 } from "@parmana/policy";

import { closeOpenReviewsIn } from "../../src/policyV2/createPolicyV2Runtime.js";

const NOW = new Date("2026-12-17T10:00:00.000Z");
const CAP = "payments:refund";

/** A store with the two methods the close path uses, checking the read version as the real store does. */
function memoryStore() {
  const data = new Map<string, { body: unknown; version: number }>();
  return {
    data,
    async load<T>(name: string) {
      return data.get(name) as { body: T; version: number } | undefined;
    },
    async commitSnapshots(
      snapshots: Record<string, { body: unknown; readVersion: number }>,
    ) {
      for (const [name, snap] of Object.entries(snapshots)) {
        const current = data.get(name)?.version ?? 0;
        if (snap.readVersion !== current) throw new Error("stale write");
      }
      for (const [name, snap] of Object.entries(snapshots)) {
        const current = data.get(name)?.version ?? 0;
        data.set(name, { body: snap.body, version: current + 1 });
      }
      return undefined;
    },
  };
}

function openReview(reviews: policyV2.review.ReviewQueue) {
  reviews.grant("parmana-1", {
    reviewerId: "rev-1",
    capability: CAP,
    maxAmount: 50_000,
  });
  return reviews.open({
    decisionRecord: { recordId: "ev-1", hash: "0".repeat(64) },
    capability: CAP,
    target: "INV-1",
    requester: "agent-7",
    decisionRef: {
      policyHash: "a".repeat(64),
      matchedRuleId: "review-high-risk-score",
    },
    reason: "High risk.",
    view: {
      capability: CAP,
      target: "INV-1",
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

describe("closing open reviews on a kill switch trip (ADR-0017)", () => {
  it("expires the open review and closes its alert, in one write", async () => {
    const reviews = new policyV2.review.ReviewQueue(() => NOW);
    const item = openReview(reviews);
    const alerts = new policyV2.alerts.AlertBoard(
      () => NOW,
      () => false,
    );
    alerts.raise({
      ref: `review-${item.id}`,
      kind: "review",
      class: "blocking",
      assignee: "rev-1",
      openedAt: NOW.toISOString(),
      deadline: item.dueAt,
      explanation: "A refund is waiting for a second reviewer.",
      consequence: "The refund stays blocked.",
      steps: ["Decide the review."],
      helpRef: "help/review",
    });

    const store = memoryStore();
    store.data.set("review", { body: reviews.snapshot(), version: 1 });
    store.data.set("alerts", { body: alerts.snapshot(), version: 1 });

    const closed = await closeOpenReviewsIn(store as never, NOW);

    expect(closed).toBe(1);
    const reviewAfter = new policyV2.review.ReviewQueue(() => NOW);
    reviewAfter.load(
      store.data.get("review")!.body as policyV2.review.ReviewSnapshot,
    );
    expect(reviewAfter.get(item.id)?.status).toBe("expired");
    const alertAfter = new policyV2.alerts.AlertBoard(
      () => NOW,
      () => false,
    );
    alertAfter.load(
      store.data.get("alerts")!.body as policyV2.alerts.AlertSnapshot,
    );
    expect(alertAfter.findByRef(`review-${item.id}`)?.status).toBe("closed");
  });

  it("does nothing when there is no review state", async () => {
    expect(await closeOpenReviewsIn(memoryStore() as never, NOW)).toBe(0);
  });
});
