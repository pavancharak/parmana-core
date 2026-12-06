import { describe, expect, it } from "vitest";

import type { ExecutionResult, StuckExecutionOutcome } from "@parmana/shared";

import { MemoryExecutionOutcomeStore } from "../../src/MemoryExecutionOutcomeStore.js";
import {
  reconcileStuckOutcomes,
  unresolvedOutcomeResolver,
  type StuckOutcomeResolver,
} from "../../src/outcome-reconciler.js";

const NOW = new Date("2026-12-06T12:00:00Z");
const EXPIRED = "2026-12-06T11:00:00Z";
const LIVE = "2026-12-06T13:00:00Z";

const RESULT: ExecutionResult = {
  success: true,
  executedAt: new Date("2026-12-06T10:59:00Z"),
} as ExecutionResult;

async function storeWith(...rows: [string, string][]) {
  const store = new MemoryExecutionOutcomeStore();
  for (const [nonce, expiresAt] of rows) {
    await store.begin(nonce, expiresAt);
  }
  return store;
}

function resolverFrom(
  answers: Record<string, Awaited<ReturnType<StuckOutcomeResolver["resolve"]>>>,
): StuckOutcomeResolver {
  return {
    async resolve(stuck: StuckExecutionOutcome) {
      const answer = answers[stuck.nonce];
      if (answer === undefined) throw new Error("lookup failed");
      return answer;
    },
  };
}

describe("reconcileStuckOutcomes (G-125 Part 3)", () => {
  it("leaves every stuck row in flight when no lookup is configured, and reports it", async () => {
    const store = await storeWith(["n1", EXPIRED]);

    const report = await reconcileStuckOutcomes({
      store,
      resolver: unresolvedOutcomeResolver,
      now: NOW,
    });

    expect(report.checked).toBe(1);
    expect(report.unresolved.map((row) => row.nonce)).toEqual(["n1"]);
    expect((await store.get("n1"))?.status).toBe("in_flight");
  });

  it("records a provider-confirmed completion and returns the result on replay", async () => {
    const store = await storeWith(["n1", EXPIRED]);

    const report = await reconcileStuckOutcomes({
      store,
      resolver: resolverFrom({
        n1: { status: "completed", result: RESULT },
      }),
      now: NOW,
    });

    expect(report.completed).toEqual(["n1"]);
    expect((await store.get("n1"))?.status).toBe("completed");
  });

  it("records a provider-confirmed non-execution as failed", async () => {
    const store = await storeWith(["n1", EXPIRED]);

    const report = await reconcileStuckOutcomes({
      store,
      resolver: resolverFrom({
        n1: { status: "failed", reason: "provider has no record of it" },
      }),
      now: NOW,
    });

    expect(report.failed).toEqual(["n1"]);
    expect(await store.get("n1")).toEqual({
      status: "failed",
      reason: "provider has no record of it",
    });
  });

  it("never touches an authorization that has not yet expired", async () => {
    const store = await storeWith(["live", LIVE]);

    const report = await reconcileStuckOutcomes({
      store,
      resolver: resolverFrom({
        live: { status: "failed", reason: "should not be applied" },
      }),
      now: NOW,
    });

    expect(report.checked).toBe(0);
    expect((await store.get("live"))?.status).toBe("in_flight");
  });

  it("keeps going when one lookup throws, and reports that row as an error", async () => {
    const store = await storeWith(["bad", EXPIRED], ["good", EXPIRED]);

    const report = await reconcileStuckOutcomes({
      store,
      resolver: resolverFrom({
        good: { status: "failed", reason: "not executed" },
      }),
      now: NOW,
    });

    expect(report.errors.map((error) => error.nonce)).toEqual(["bad"]);
    expect(report.failed).toEqual(["good"]);
    expect((await store.get("bad"))?.status).toBe("in_flight");
  });
});
