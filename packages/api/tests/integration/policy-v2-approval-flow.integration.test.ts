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
  APPROVED_TARGET,
  CAPABILITY,
  NOW,
  accountsSource,
  approvalRegister,
  signedApproval,
} from "../helpers/policy-v2-test-store.js";

/**
 * The approval flow on a real database. An approval is spent once: its nonce is recorded in
 * policy_v2_nonces by the commit that uses it, so a second use is refused whether it comes later or
 * races the first. These use the Postgres store and nonce table.
 */

const databaseConfigured = resolveDatabaseGate("Policy v2 approval flow");

const TRUNCATE =
  "TRUNCATE policy_v2_state, policy_v2_evidence, policy_v2_review_claims, policy_v2_nonces";

function payment(transactionId: string, approval: unknown) {
  return {
    capability: CAPABILITY,
    transactionId,
    target: APPROVED_TARGET,
    parameters: {},
    signals: { invoiceAmount: 9000 },
    approvals: { financeApproval: approval },
  };
}

describe.skipIf(!databaseConfigured)(
  "policy v2 approval flow (live database)",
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
      await pool.query(TRUNCATE);
      await store.save("register", approvalRegister().snapshot(), 0);
    });

    afterAll(async () => {
      // Leave the shared database as it was found.
      await pool.query(TRUNCATE);
      await releasePolicyV2SuiteLock(lock!);
      await pool.end();
    });

    function service(
      target: policyV2.persistence.PolicyV2Store = store,
    ): PolicyV2DecisionService {
      return new PolicyV2DecisionService({
        store: target,
        // The nonce store shares the service's clock. Otherwise a fixed test date would be judged
        // against the real one, and an approval would look expired to the nonce table.
        nonces: new policyV2.persistence.PolicyV2NonceStore(pool, () => NOW),
        enabledCapabilities: new Set([CAPABILITY]),
        sources: accountsSource(),
        now: () => NOW,
      });
    }

    async function approvalNonceRows(nonce: string): Promise<number> {
      const rows = await pool.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM policy_v2_nonces WHERE nonce = $1",
        [nonce],
      );
      return rows.rows[0]!.n;
    }

    it("approves a payment the approver signed, and records its approval nonce", async () => {
      const outcome = await service().decide(
        payment("tx-1", signedApproval(9000, "pg-approve")),
        "partner-a",
      );

      expect(outcome.outcome).toBe("APPROVE");
      expect(outcome.released).toBe(false);
      expect(await approvalNonceRows("pg-approve")).toBe(1);
      expect(await store.readEvidence()).toHaveLength(1);
    });

    it("refuses the same approval on a later payment, and records nothing for the refusal", async () => {
      const approval = signedApproval(9000, "pg-replay");
      await service().decide(payment("tx-1", approval), "partner-a");

      const replay = await service().decide(
        payment("tx-2", approval),
        "partner-a",
      );

      expect(replay.outcome).toBe("REJECT");
      expect(await approvalNonceRows("pg-replay")).toBe(1);
      expect(await store.readEvidence()).toHaveLength(2);
    });

    it("spends the approval once when two payments race to use it", async () => {
      // Both requests read the evidence chain before either commits, so both pass the approval check:
      // nothing is spent yet. The first commit records the nonce. The second commit is refused on the
      // evidence chain before it writes, is retried, and now finds the approval spent. The retry sees
      // the stored nonce, so the second request is refused without ever spending it.
      const approval = signedApproval(9000, "pg-race");
      let arrived = 0;
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let conflicts = 0;
      const racing = Object.assign(Object.create(store), {
        async readEvidence() {
          const evidence = await store.readEvidence();
          arrived += 1;
          if (arrived === 2) release();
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
      }) as policyV2.persistence.PolicyV2Store;

      const [first, second] = await Promise.all([
        service(racing).decide(payment("tx-a", approval), "partner-a"),
        service(racing).decide(payment("tx-b", approval), "partner-b"),
      ]);

      const outcomes = [first.outcome, second.outcome].sort();
      expect(outcomes).toEqual(["APPROVE", "REJECT"]);
      expect(conflicts).toBe(1);
      expect(await approvalNonceRows("pg-race")).toBe(1);
      expect(await store.readEvidence()).toHaveLength(2);
    });

    it("keeps the approval unspent when a commit is refused before it writes, so the retry can use it", async () => {
      const approval = signedApproval(9000, "pg-retry");
      let refusals = 1;
      const flaky = Object.assign(Object.create(store), {
        async commitDecision(commit: policyV2.persistence.DecisionCommit) {
          if (refusals > 0) {
            refusals -= 1;
            throw new policyV2.persistence.PersistenceConflictError(
              "Lost a race before writing.",
            );
          }
          return store.commitDecision(commit);
        },
      }) as policyV2.persistence.PolicyV2Store;

      const outcome = await service(flaky).decide(
        payment("tx-1", approval),
        "partner-a",
      );

      expect(outcome.outcome).toBe("APPROVE");
      expect(await approvalNonceRows("pg-retry")).toBe(1);
      expect(await store.readEvidence()).toHaveLength(1);
    });
  },
);
