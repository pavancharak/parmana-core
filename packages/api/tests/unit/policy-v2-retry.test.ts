import { describe, expect, it } from "vitest";
import { policyV2 } from "@parmana/policy";

import {
  FLAGGED,
  approvedReviewStore,
  serviceFor,
} from "../helpers/policy-v2-test-store.js";

/**
 * A decision refused because another writer saved first is decided again, from the state now
 * stored. The retry is bounded, and nothing is recorded by a try that does not commit.
 */

/** A store whose next `failures` commits are refused as conflicts, as if another writer saved first. */
function flakyStore(
  base: Awaited<ReturnType<typeof approvedReviewStore>>,
  failures: number,
) {
  const counter = { attempts: 0, failuresLeft: failures };
  return {
    counter,
    ...base,
    async commitDecision(commit: policyV2.persistence.DecisionCommit) {
      counter.attempts += 1;
      if (counter.failuresLeft > 0) {
        counter.failuresLeft -= 1;
        throw new policyV2.persistence.PersistenceConflictError(
          "Another writer saved first.",
        );
      }
      return base.commitDecision(commit);
    },
  };
}

describe("policy v2 decision retry on conflict", () => {
  it("decides again after another writer saved first, and records the decision once", async () => {
    const base = await approvedReviewStore();
    const store = flakyStore(base, 1);

    const response = await serviceFor(store).decide(FLAGGED, "partner-a");

    expect(response.outcome).toBe("REVIEW");
    expect(response.reviewId).toBeDefined();
    expect(store.counter.attempts).toBe(2);
    expect(base.evidence).toHaveLength(1);
  });

  it("gives up after the last attempt, and records nothing", async () => {
    const base = await approvedReviewStore();
    const store = flakyStore(base, 99);

    await expect(
      serviceFor(store).decide(FLAGGED, "partner-a"),
    ).rejects.toBeInstanceOf(policyV2.persistence.PersistenceConflictError);

    expect(store.counter.attempts).toBe(3);
    expect(base.evidence).toHaveLength(0);
    expect(base.usedNonces.size).toBe(0);
  });
});
