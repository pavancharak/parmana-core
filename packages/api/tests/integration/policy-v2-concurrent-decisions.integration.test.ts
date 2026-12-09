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
 * Two identical requests decided on a real database, forced into the race.
 *
 * A barrier holds both requests after they have read the stored state and before either commits.
 * Both therefore see the same empty evidence chain. The first commit succeeds; the second is refused
 * as a conflict before it writes anything, is retried, finds the review item the first one opened,
 * and records its own decision. The outcome is the same every run: exactly one conflict, one review
 * item, two decisions.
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

    /**
     * The real store, with two hooks. After each attempt has read the evidence chain, the attempt
     * waits at the barrier until both attempts have read it. Each refused commit is counted.
     */
    function racingStore(parties: number) {
      let arrived = 0;
      let conflicts = 0;
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const wrapped = Object.assign(Object.create(store), {
        async readEvidence() {
          const evidence = await store.readEvidence();
          arrived += 1;
          if (arrived === parties) release();
          await gate;
          return evidence;
        },
        async commitDecision(commit: policyV2.persistence.DecisionCommit) {
          try {
            return await store.commitDecision(commit);
          } catch (error) {
            if (error instanceof policyV2.persistence.PersistenceConflictError)
              conflicts += 1;
            throw error;
          }
        },
      });
      return { wrapped, conflicts: () => conflicts };
    }

    it("two identical requests at once hold one review item, record two decisions, and retry once", async () => {
      const racing = racingStore(2);
      const service = new PolicyV2DecisionService({
        store: racing.wrapped,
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

      expect(racing.conflicts()).toBe(1);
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
