import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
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

    it("a decision in another OS process waits while this process holds the lock", async () => {
      const holder = await pool.connect();
      const worker = startWorker(["lock"]);
      try {
        await holder.query("SELECT pg_advisory_lock(hashtextextended($1, 0))", [
          `policy-v2-decision:${CAPABILITY}`,
        ]);

        // Wait until the other process is queued on the advisory lock, so the check below does not
        // pass only because that process has not started yet.
        await waitFor(async () => {
          const result = await pool.query<{ n: number }>(
            "SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND NOT granted",
          );
          return result.rows[0]!.n >= 1;
        });
        expect(worker.stdout()).toBe("");

        await holder.query(
          "SELECT pg_advisory_unlock(hashtextextended($1, 0))",
          [`policy-v2-decision:${CAPABILITY}`],
        );
        expect(await worker.exited).toBe(0);
        expect(worker.stdout()).toContain("entered");
      } finally {
        worker.child.kill();
        await holder
          .query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [
            `policy-v2-decision:${CAPABILITY}`,
          ])
          .catch(() => undefined);
        holder.release();
      }
    }, 60_000);

    it("two OS processes deciding the same request at once: one review item, no conflict", async () => {
      const first = startWorker(["decide", "partner-a"]);
      const second = startWorker(["decide", "partner-b"]);
      const codes = await Promise.all([first.exited, second.exited]);
      expect(codes, `${first.stderr()}${second.stderr()}`).toEqual([0, 0]);

      const results = [first, second].map(
        (worker) =>
          JSON.parse(worker.stdout().trim().split("\n").pop()!) as {
            outcome: string;
            reviewId: string;
            conflicts: number;
          },
      );
      for (const result of results) {
        expect(result.outcome).toBe("REVIEW");
        expect(result.conflicts).toBe(0);
      }
      expect(results[1]!.reviewId).toBe(results[0]!.reviewId);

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
    }, 120_000);
  },
);

const WORKER = fileURLToPath(
  new URL("../helpers/policy-v2-worker.ts", import.meta.url),
);
const API_ROOT = fileURLToPath(new URL("../..", import.meta.url));

/** Runs the worker in its own OS process. `stdout()` and `stderr()` read what it has printed so far. */
function startWorker(args: string[]) {
  const child: ChildProcess = spawn(
    process.execPath,
    ["--import", "tsx", WORKER, ...args],
    { cwd: API_ROOT, env: process.env },
  );
  let out = "";
  let err = "";
  child.stdout!.on("data", (chunk: Buffer) => (out += chunk.toString()));
  child.stderr!.on("data", (chunk: Buffer) => (err += chunk.toString()));
  const exited = new Promise<number>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? -1));
  });
  return {
    child,
    exited,
    stdout: () => out,
    stderr: () => err,
  };
}

/** Polls until `check` is true, or fails after `timeoutMs`. */
async function waitFor(check: () => Promise<boolean>, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`condition not met within ${timeoutMs} ms`);
}
