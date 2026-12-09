import { Pool } from "pg";
import type { PoolClient } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { resolveDatabaseGate } from "../../../../test-support/database-gate.js";
import {
  acquirePolicyV2SuiteLock,
  releasePolicyV2SuiteLock,
} from "../helpers/policy-v2-database-lock.js";
import { EvidenceLog, type EvidenceRecord } from "../../src/v2/evidence.js";
import {
  PersistenceConflictError,
  PolicyV2NonceStore,
  PolicyV2Store,
} from "../../src/v2/persistence.js";

/**
 * A decision's nonces are recorded only when the decision commits, in the same transaction as its
 * evidence and snapshots. A refused commit uses none of them, so the approval it checked stays
 * usable for a retry.
 */

const databaseConfigured = resolveDatabaseGate("Policy v2 decision nonces");
const NOW = "2026-11-18T09:00:00.000Z";
const FUTURE = "2099-01-01T00:00:00.000Z";

function recordFor(id: string, log: EvidenceLog): EvidenceRecord {
  return log.append({
    recordId: id,
    decidedAt: NOW,
    request: {
      capability: "erp:pay-invoice",
      transactionId: id,
      target: "INV-1",
      parameters: {},
      signals: {},
    },
    policyHash: "a".repeat(64),
    decision: {
      outcome: "REVIEW",
      reason: "needs a person",
      policy: { capability: "erp:pay-invoice", hash: "a".repeat(64) },
      values: {},
    },
    inputs: { answers: {}, approvals: {} },
    snapshot: {
      sources: [],
      approvers: [],
      registerView: { sources: {} },
      thresholds: {},
    },
  });
}

describe.skipIf(!databaseConfigured)(
  "policy v2 decision nonces (live database)",
  () => {
    let pool: Pool;
    let store: PolicyV2Store;
    let nonces: PolicyV2NonceStore;
    let lock: PoolClient | undefined;

    beforeAll(async () => {
      pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
      lock = await acquirePolicyV2SuiteLock(pool);
      store = new PolicyV2Store(pool);
      nonces = new PolicyV2NonceStore(pool);
    });

    beforeEach(async () => {
      await pool.query(
        "TRUNCATE policy_v2_state, policy_v2_evidence, policy_v2_review_claims, policy_v2_nonces",
      );
    });

    afterAll(async () => {
      // Leave the shared database as it was found.
      await pool.query(
        "TRUNCATE policy_v2_state, policy_v2_evidence, policy_v2_review_claims, policy_v2_nonces",
      );
      await releasePolicyV2SuiteLock(lock!);
      await pool.end();
    });

    it("records the nonces a decision used when it commits", async () => {
      const log = new EvidenceLog();
      await store.commitDecision({
        record: recordFor("ev-1", log),
        nonces: [{ nonce: "n-1", expiresAt: FUTURE }],
      });
      expect(await nonces.isConsumed("n-1")).toBe(true);
    });

    it("records no nonce when the commit is refused, so the approval can still be used", async () => {
      const log = new EvidenceLog();
      await store.save("review", { items: [] }, 0); // now at version 1

      // The same decision record is committed twice: once refused, once succeeding.
      const record = recordFor("ev-1", log);

      // A stale review version refuses the whole commit.
      await expect(
        store.commitDecision({
          record,
          review: { body: { items: [] }, readVersion: 0 },
          nonces: [{ nonce: "n-2", expiresAt: FUTURE }],
        }),
      ).rejects.toBeInstanceOf(PersistenceConflictError);

      expect(await nonces.isConsumed("n-2")).toBe(false);
      expect(await store.readEvidence()).toHaveLength(0);

      // The retry, with the right version, uses the same approval and succeeds.
      await store.commitDecision({
        record,
        review: { body: { items: [] }, readVersion: 1 },
        nonces: [{ nonce: "n-2", expiresAt: FUTURE }],
      });
      expect(await nonces.isConsumed("n-2")).toBe(true);
      expect(await store.readEvidence()).toHaveLength(1);
    });

    it("refuses a commit whose nonce is already recorded, and writes nothing", async () => {
      const log = new EvidenceLog();
      const first = recordFor("ev-1", log);
      const second = recordFor("ev-2", log);

      await store.commitDecision({
        record: first,
        nonces: [{ nonce: "n-3", expiresAt: FUTURE }],
      });

      await expect(
        store.commitDecision({
          record: second,
          nonces: [{ nonce: "n-3", expiresAt: FUTURE }],
        }),
      ).rejects.toBeInstanceOf(PersistenceConflictError);

      expect(await store.readEvidence()).toHaveLength(1);
    });
  },
);
