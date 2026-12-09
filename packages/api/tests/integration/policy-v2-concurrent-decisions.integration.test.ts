import { Pool } from "pg";
import type { PoolClient } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { policyV2 } from "@parmana/policy";

import { resolveDatabaseGate } from "../helpers/database-availability.js";
import {
  acquirePolicyV2SuiteLock,
  releasePolicyV2SuiteLock,
} from "../../../policy/tests/helpers/policy-v2-database-lock.js";
import { PolicyV2DecisionService } from "../../src/policyV2/policyV2Decisions.js";
import {
  CAPABILITY,
  FLAGGED,
  NOW,
  approvedReviewRegister,
} from "../helpers/policy-v2-test-store.js";

/**
 * Two identical requests decided at the same moment, on a real database. Both read the same empty
 * state. Usually one commit is refused as a conflict and retried; the retry finds the item the other
 * request opened, and the two requests end with one review item and two decisions. The race is
 * timing-dependent: in a measured run of eight, seven hit exactly one conflict and one hit none, so
 * this test asserts the outcome, not that a retry happened. The retry path itself is pinned
 * deterministically in tests/unit/policy-v2-retry.test.ts.
 */

const databaseConfigured = resolveDatabaseGate(
  "Policy v2 concurrent decisions",
);

describe.skipIf(!databaseConfigured)(
  "policy v2 concurrent decisions (live database)",
  () => {
    let pool: Pool;
    let store: policyV2.persistence.PolicyV2Store;
    let lock: PoolClient | undefined;

    beforeAll(async () => {
      pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
      lock = await acquirePolicyV2SuiteLock(pool);
      store = new policyV2.persistence.PolicyV2Store(pool);
    });

    beforeEach(async () => {
      await pool.query(
        "TRUNCATE policy_v2_state, policy_v2_evidence, policy_v2_review_claims, policy_v2_nonces",
      );
      await store.save("register", approvedReviewRegister().snapshot(), 0);
    });

    afterAll(async () => {
      // Leave the shared database as it was found.
      await pool.query(
        "TRUNCATE policy_v2_state, policy_v2_evidence, policy_v2_review_claims, policy_v2_nonces",
      );
      await releasePolicyV2SuiteLock(lock!);
      await pool.end();
    });

    it("two identical requests at once hold one review item and record two decisions", async () => {
      const service = new PolicyV2DecisionService({
        store,
        nonces: new policyV2.persistence.PolicyV2NonceStore(pool),
        enabledCapabilities: new Set([CAPABILITY]),
        sources: async () => {
          throw new Error("no source");
        },
        now: () => NOW,
      });

      const [first, second] = await Promise.all([
        service.decide(FLAGGED, "partner-a"),
        service.decide(FLAGGED, "partner-b"),
      ]);

      expect(first.outcome).toBe("REVIEW");
      expect(second.outcome).toBe("REVIEW");
      expect(first.reviewId).toBeDefined();
      expect(second.reviewId).toBe(first.reviewId);

      expect(await store.readEvidence()).toHaveLength(2);

      const review = await store.load<{ items: { status: string }[] }>(
        "review",
      );
      expect(
        review!.body.items.filter((i) => i.status === "open"),
      ).toHaveLength(1);
      const claims = await pool.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM policy_v2_review_claims",
      );
      expect(claims.rows[0]!.n).toBe(1);
    });
  },
);
