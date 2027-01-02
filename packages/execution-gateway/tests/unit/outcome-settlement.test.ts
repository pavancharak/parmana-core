import { describe, expect, it } from "vitest";

import type {
  ExecutionResult,
  StuckExecutionOutcome,
  StuckOutcomeSettlement,
} from "@parmana/shared";

import { MemoryExecutionOutcomeStore } from "../../src/MemoryExecutionOutcomeStore.js";
import {
  reconcileStuckOutcomes,
  type StuckOutcomeResolver,
} from "../../src/outcome-reconciler.js";

// D45 step 4: a settled outcome is applied to its execution before the outcome
// row is written, and the row records the business transaction it belongs to.

const NOW = new Date("2027-01-02T12:00:00Z");
const EXPIRED = "2027-01-02T11:00:00Z";

const RESULT = {
  success: true,
  executedAt: new Date("2027-01-02T10:59:00Z"),
} as ExecutionResult;

const completedResolver: StuckOutcomeResolver = {
  async resolve() {
    return { status: "completed", result: RESULT };
  },
};

describe("outcome settlement (D45 step 4)", () => {
  it("records the business transaction on the row and returns it when listing stuck rows", async () => {
    const store = new MemoryExecutionOutcomeStore();
    await store.begin("n1", EXPIRED, "stripe", "btx-1");

    const [row] = await store.listStuck(NOW);

    expect(row?.businessTransactionId).toBe("btx-1");
  });

  it("applies the settlement before the row is written, with the row's transaction", async () => {
    const store = new MemoryExecutionOutcomeStore();
    await store.begin("n1", EXPIRED, "stripe", "btx-1");
    const calls: string[] = [];
    const seen: StuckOutcomeSettlement[] = [];

    await reconcileStuckOutcomes({
      store,
      resolvers: new Map([["stripe", completedResolver]]),
      now: NOW,
      onSettled: async (row: StuckExecutionOutcome, settlement) => {
        calls.push(`settled:${row.businessTransactionId}`);
        seen.push(settlement);
        expect((await store.get("n1"))?.status).toBe("in_flight");
      },
    });

    expect(calls).toEqual(["settled:btx-1"]);
    expect(seen[0]?.status).toBe("completed");
    expect((await store.get("n1"))?.status).toBe("completed");
  });

  it("leaves the row in flight and reports the error when applying the settlement fails", async () => {
    const store = new MemoryExecutionOutcomeStore();
    await store.begin("n1", EXPIRED, "stripe", "btx-1");

    const report = await reconcileStuckOutcomes({
      store,
      resolvers: new Map([["stripe", completedResolver]]),
      now: NOW,
      onSettled: async () => {
        throw new Error("trust record unavailable");
      },
    });

    expect(report.completed).toEqual([]);
    expect(report.errors.map((row) => row.nonce)).toEqual(["n1"]);
    expect((await store.get("n1"))?.status).toBe("in_flight");
  });

  it("reports a row that predates transaction recording as unresolved, without settling it", async () => {
    const store = new MemoryExecutionOutcomeStore();
    await store.begin("n1", EXPIRED, "stripe");
    let settled = false;

    const report = await reconcileStuckOutcomes({
      store,
      resolvers: new Map([["stripe", completedResolver]]),
      now: NOW,
      onSettled: async () => {
        settled = true;
      },
    });

    expect(settled).toBe(false);
    expect(report.unresolved.map((row) => row.nonce)).toEqual(["n1"]);
    expect(report.unresolved[0]?.detail).toContain("predates");
    expect((await store.get("n1"))?.status).toBe("in_flight");
  });

  it("does not call the settlement for a row the resolver cannot prove", async () => {
    const store = new MemoryExecutionOutcomeStore();
    await store.begin("n1", EXPIRED, "stripe", "btx-1");
    let settled = false;

    await reconcileStuckOutcomes({
      store,
      resolvers: new Map([
        [
          "stripe",
          {
            async resolve() {
              return { status: "unresolved", detail: "provider silent" };
            },
          },
        ],
      ]),
      now: NOW,
      onSettled: async () => {
        settled = true;
      },
    });

    expect(settled).toBe(false);
  });
});
