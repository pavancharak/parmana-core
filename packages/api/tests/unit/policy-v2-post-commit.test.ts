import { describe, expect, it } from "vitest";
import { policyV2 } from "@parmana/policy";

import {
  PolicyV2DecisionService,
  type PolicyV2StateStore,
} from "../../src/policyV2/policyV2Decisions.js";
import type { NotificationChannels } from "../../src/policyV2/policyV2Notifications.js";
import {
  CAPABILITY,
  FLAGGED,
  NOW,
  approvedReviewStore,
} from "../helpers/policy-v2-test-store.js";

/**
 * A conflict after the decision has committed is not retried. The decision is recorded at that
 * point, so running it again would record it twice. The failure is reported to the caller instead.
 *
 * The only write after the commit is the delivery-failure record, which a review's alert can
 * cause: a configured channel with no contact for the group the alert goes to.
 */
describe("a conflict after the commit", () => {
  it("is reported without a second decision being recorded", async () => {
    const base = await approvedReviewStore();
    let commits = 0;
    const store = {
      ...base,
      commitDecision: async (commit: policyV2.persistence.DecisionCommit) => {
        commits += 1;
        return base.commitDecision(commit);
      },
      // The alert snapshot written after the commit loses to another writer.
      commitSnapshots: async () => {
        throw new policyV2.persistence.PersistenceConflictError(
          "alerts changed after the decision was committed.",
        );
      },
    };
    // A channel is configured, so a message with no contact becomes a delivery failure. The channel
    // is never called: no address is found for the group.
    const channels = { email: {} } as unknown as NotificationChannels;
    const service = new PolicyV2DecisionService({
      store: store as unknown as PolicyV2StateStore,
      enabledCapabilities: new Set([CAPABILITY]),
      sources: async () => {
        throw new Error("no source");
      },
      channels,
      now: () => NOW,
    });

    await expect(service.decide(FLAGGED, "partner-a")).rejects.toBeInstanceOf(
      policyV2.persistence.PersistenceConflictError,
    );
    expect(commits).toBe(1);
    expect(await base.readEvidence()).toHaveLength(1);
  });
});
