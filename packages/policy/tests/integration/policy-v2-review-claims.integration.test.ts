import { Pool } from "pg";
import type { PoolClient } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { resolveDatabaseGate } from "../../../../test-support/database-gate.js";
import {
  acquirePolicyV2SuiteLock,
  releasePolicyV2SuiteLock,
} from "../helpers/policy-v2-database-lock.js";
import {
  PersistenceConflictError,
  PolicyV2Store,
} from "../../src/v2/persistence.js";

/**
 * One open review item per held action, enforced by the database. The unique index on
 * policy_v2_review_claims.identity is what these tests exercise: each test uses the store's own
 * version check correctly, so a refusal here can only come from the index.
 */

const databaseConfigured = resolveDatabaseGate("Policy v2 review claims");
const IDENTITY = "a".repeat(64);
const OTHER_IDENTITY = "b".repeat(64);

function item(id: string, identity: string, status = "open") {
  return {
    id,
    status,
    identity,
    capability: "erp:pay-invoice",
    target: "INV-1",
  };
}

describe.skipIf(!databaseConfigured)(
  "policy v2 review claims (live database)",
  () => {
    let pool: Pool;
    let store: PolicyV2Store;
    let lock: PoolClient | undefined;

    beforeAll(async () => {
      pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
      lock = await acquirePolicyV2SuiteLock(pool);
      store = new PolicyV2Store(pool);
    });

    beforeEach(async () => {
      await pool.query(
        "TRUNCATE policy_v2_state, policy_v2_evidence, policy_v2_review_claims",
      );
    });

    afterAll(async () => {
      // Leave the shared database as it was found.
      await pool.query(
        "TRUNCATE policy_v2_state, policy_v2_evidence, policy_v2_review_claims",
      );
      await releasePolicyV2SuiteLock(lock!);
      await pool.end();
    });

    async function claims(): Promise<string[]> {
      const result = await pool.query<{ item_id: string }>(
        "SELECT item_id FROM policy_v2_review_claims ORDER BY item_id",
      );
      return result.rows.map((row) => row.item_id);
    }

    it("refuses a second open item for an identity, and writes nothing", async () => {
      await store.save("review", { items: [item("review-1", IDENTITY)] }, 0);

      await expect(
        store.save(
          "review",
          {
            items: [item("review-1", IDENTITY), item("review-2", IDENTITY)],
          },
          1,
        ),
      ).rejects.toBeInstanceOf(PersistenceConflictError);

      expect((await store.load("review"))?.version).toBe(1);
      expect(await claims()).toEqual(["review-1"]);
    });

    it("releases an identity when its item is decided, so a new item can open for it", async () => {
      await store.save("review", { items: [item("review-1", IDENTITY)] }, 0);

      // review-1 is approved and review-2 opens for the same identity, in one write.
      await store.save(
        "review",
        {
          items: [
            item("review-1", IDENTITY, "approved"),
            item("review-2", IDENTITY),
          ],
        },
        1,
      );

      expect(await claims()).toEqual(["review-2"]);
    });

    it("holds different identities side by side", async () => {
      await store.save(
        "review",
        {
          items: [item("review-1", IDENTITY), item("review-2", OTHER_IDENTITY)],
        },
        0,
      );

      expect(await claims()).toEqual(["review-1", "review-2"]);
    });

    it("lets only one of two concurrent writers open an item for the same identity", async () => {
      await store.save("review", { items: [] }, 0);

      // Both writers read version 1. The version check lets one of them through; the claim is
      // what stops the other from opening a second item for the same identity.
      const results = await Promise.allSettled([
        store.save("review", { items: [item("review-a", IDENTITY)] }, 1),
        store.save("review", { items: [item("review-b", IDENTITY)] }, 1),
      ]);

      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
        PersistenceConflictError,
      );
      expect(await claims()).toHaveLength(1);
    });
  },
);
