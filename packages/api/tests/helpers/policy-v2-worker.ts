/**
 * A separate OS process used by the cross-process serialisation tests.
 *
 *   tsx policy-v2-worker.ts decide <caller>   runs one FLAGGED decision and prints its outcome as JSON
 *   tsx policy-v2-worker.ts lock              takes the capability lock, prints "entered", then exits
 *
 * It reads TEST_DATABASE_URL and uses the same store, nonce table and capability as the test that
 * spawns it. Anything it cannot do exits non-zero with the message on stderr.
 */
import { Pool } from "pg";
import { policyV2 } from "@parmana/policy";

import { PolicyV2DecisionService } from "../../src/policyV2/policyV2Decisions.js";
import { CAPABILITY, FLAGGED, NOW } from "./policy-v2-test-store.js";

async function main(): Promise<void> {
  const [mode, caller] = process.argv.slice(2);
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  try {
    const store = new policyV2.persistence.PolicyV2Store(pool);

    if (mode === "lock") {
      await store.withCapabilityLock(CAPABILITY, async () => {
        console.log("entered");
      });
      return;
    }

    if (mode === "decide") {
      // Count commit conflicts, so a retry that succeeded is still visible to the test.
      let conflicts = 0;
      const counted = Object.assign(Object.create(store), {
        async commitDecision(commit: policyV2.persistence.DecisionCommit) {
          try {
            await store.commitDecision(commit);
          } catch (error) {
            if (error instanceof policyV2.persistence.PersistenceConflictError)
              conflicts += 1;
            throw error;
          }
        },
      });
      const service = new PolicyV2DecisionService({
        store: counted,
        nonces: new policyV2.persistence.PolicyV2NonceStore(pool),
        enabledCapabilities: new Set([CAPABILITY]),
        sources: async () => {
          throw new Error("no source");
        },
        now: () => NOW,
      });
      const decision = await service.decide(FLAGGED, caller!);
      console.log(
        JSON.stringify({
          outcome: decision.outcome,
          reviewId: decision.reviewId,
          conflicts,
        }),
      );
      return;
    }

    throw new Error(`unknown mode: ${mode}`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
