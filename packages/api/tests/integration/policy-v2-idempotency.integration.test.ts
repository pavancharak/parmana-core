import { Pool } from "pg";
import type { PoolClient } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { policyV2 } from "@parmana/policy";

import { resolveDatabaseGate } from "../helpers/database-availability.js";
import {
  acquirePolicyV2SuiteLock,
  releasePolicyV2SuiteLock,
} from "../../../policy/tests/helpers/policy-v2-database-lock.js";
import {
  IdempotencyKeyReusedError,
  PolicyV2DecisionService,
} from "../../src/policyV2/policyV2Decisions.js";
import {
  CAPABILITY,
  FLAGGED,
  NOW,
  approvedReviewRegister,
} from "../helpers/policy-v2-test-store.js";

/**
 * Idempotency keys on a real database. The key is stored in policy_v2_idempotency in the same
 * transaction as the decision, so two concurrent requests with one key cannot both record a
 * decision: the loser's commit is refused on the primary key, retried, and answered from the
 * stored response.
 */

const databaseConfigured = resolveDatabaseGate("Policy v2 idempotency");

describe.skipIf(!databaseConfigured)(
  "policy v2 idempotency keys (live database)",
  () => {
    let pool: Pool;
    let store: policyV2.persistence.PolicyV2Store;
    let lock: PoolClient | undefined;

    const TRUNCATE =
      "TRUNCATE policy_v2_state, policy_v2_evidence, policy_v2_review_claims, policy_v2_nonces, policy_v2_idempotency";

    beforeAll(async () => {
      pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
      lock = await acquirePolicyV2SuiteLock(pool);
      store = new policyV2.persistence.PolicyV2Store(pool);
    });

    beforeEach(async () => {
      await pool.query(TRUNCATE);
      await store.save("register", approvedReviewRegister().snapshot(), 0);
    });

    afterAll(async () => {
      // Leave the shared database as it was found.
      await pool.query(TRUNCATE);
      await releasePolicyV2SuiteLock(lock!);
      await pool.end();
    });

    function service(): PolicyV2DecisionService {
      return new PolicyV2DecisionService({
        store,
        nonces: new policyV2.persistence.PolicyV2NonceStore(pool),
        enabledCapabilities: new Set([CAPABILITY]),
        sources: async () => {
          throw new Error("no source");
        },
        now: () => NOW,
      });
    }

    it("two concurrent requests with one key record one decision and both get its response", async () => {
      const [first, second] = await Promise.all([
        service().decide(FLAGGED, "partner-a", "pg-race"),
        service().decide(FLAGGED, "partner-a", "pg-race"),
      ]);

      expect(second).toEqual(first);
      expect(await store.readEvidence()).toHaveLength(1);
      const keys = await pool.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM policy_v2_idempotency",
      );
      expect(keys.rows[0]!.n).toBe(1);
    });

    it("a retry after the decision answers from the stored response and records nothing", async () => {
      const first = await service().decide(FLAGGED, "partner-a", "pg-retry");
      const retry = await service().decide(FLAGGED, "partner-a", "pg-retry");

      expect(retry).toEqual(first);
      expect(await store.readEvidence()).toHaveLength(1);
    });

    it("frees a key once its window has passed: the same key is then a new decision", async () => {
      const first = await service().decide(FLAGGED, "partner-a", "pg-expiring");
      // Expire the stored key as if the retention window had passed.
      await pool.query(
        "UPDATE policy_v2_idempotency SET expires_at = $1 WHERE idempotency_key = $2",
        [new Date(NOW.getTime() - 1000).toISOString(), "pg-expiring"],
      );

      const after = await service().decide(FLAGGED, "partner-a", "pg-expiring");

      expect(after.recordId).not.toBe(first.recordId);
      expect(await store.readEvidence()).toHaveLength(2);
      const rows = await pool.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM policy_v2_idempotency WHERE idempotency_key = $1",
        ["pg-expiring"],
      );
      expect(rows.rows[0]!.n).toBe(1);
    });

    it("refuses a key used for a different request, and records nothing", async () => {
      await service().decide(FLAGGED, "partner-a", "pg-reused");

      await expect(
        service().decide(
          { ...FLAGGED, target: "invoice-other" },
          "partner-a",
          "pg-reused",
        ),
      ).rejects.toBeInstanceOf(IdempotencyKeyReusedError);
      expect(await store.readEvidence()).toHaveLength(1);
    });
  },
);
