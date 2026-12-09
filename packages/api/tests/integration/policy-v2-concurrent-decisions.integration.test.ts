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
 * Two identical requests decided at the same time, on a real database.
 *
 * Decisions for one capability are serialised, here and across processes. The second request waits
 * for the first to commit, then reads the state it wrote: it finds the review item the first one
 * opened, and records its own decision. So there is no conflict and no retry. The order of reads and
 * commits is asserted, which is what proves the requests were serialised rather than lucky.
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

    /** The real store, recording the order in which each decision reads and commits. */
    function recordingStore() {
      const events: string[] = [];
      let conflicts = 0;
      const wrapped = Object.assign(Object.create(store), {
        async readEvidence() {
          events.push("read");
          return store.readEvidence();
        },
        async commitDecision(commit: policyV2.persistence.DecisionCommit) {
          try {
            await store.commitDecision(commit);
            events.push("commit");
          } catch (error) {
            if (error instanceof policyV2.persistence.PersistenceConflictError)
              conflicts += 1;
            throw error;
          }
        },
      });
      return { wrapped, events, conflicts: () => conflicts };
    }

    it("two identical requests at once are serialised: one review item, two decisions, no conflict", async () => {
      const recording = recordingStore();
      const service = new PolicyV2DecisionService({
        store: recording.wrapped,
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

      // Each decision reads, then commits, before the next one reads.
      expect(recording.events).toEqual(["read", "commit", "read", "commit"]);
      expect(recording.conflicts()).toBe(0);

      expect(first.outcome).toBe("REVIEW");
      expect(second.outcome).toBe("REVIEW");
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

    it("waits for a decision held in another process: the Postgres lock, not only the in-process queue, serialises", async () => {
      // Another process is simulated by a connection outside this store's in-process queue. It
      // takes the same advisory lock a decision for CAPABILITY takes.
      const holder = await pool.connect();
      try {
        await holder.query("SELECT pg_advisory_lock(hashtextextended($1, 0))", [
          `policy-v2-decision:${CAPABILITY}`,
        ]);

        let entered = false;
        const decision = store.withCapabilityLock(CAPABILITY, async () => {
          entered = true;
          return "ran";
        });

        await new Promise((resolve) => setTimeout(resolve, 300));
        expect(entered).toBe(false);

        await holder.query(
          "SELECT pg_advisory_unlock(hashtextextended($1, 0))",
          [`policy-v2-decision:${CAPABILITY}`],
        );
        await expect(decision).resolves.toBe("ran");
        expect(entered).toBe(true);
      } finally {
        // A session lock survives a released connection, so unlock here even if an assertion failed.
        await holder.query(
          "SELECT pg_advisory_unlock(hashtextextended($1, 0))",
          [`policy-v2-decision:${CAPABILITY}`],
        );
        holder.release();
      }
    });
  },
);
