import { describe, expect, it } from "vitest";

import type { ExecutionResult, StuckExecutionOutcome } from "@parmana/shared";

import { MemoryExecutionOutcomeStore } from "../../src/MemoryExecutionOutcomeStore.js";
import {
  reconcileStuckOutcomes,
  type StuckOutcomeResolver,
  type StuckOutcomeResolution,
} from "../../src/outcome-reconciler.js";

const NOW = new Date("2026-12-06T12:00:00Z");
const EXPIRED = "2026-12-06T11:00:00Z";
const LIVE = "2026-12-06T13:00:00Z";

const RESULT = {
  success: true,
  executedAt: new Date("2026-12-06T10:59:00Z"),
} as ExecutionResult;

type Row = readonly [nonce: string, expiresAt: string, connectorId?: string];

async function storeWith(...rows: Row[]) {
  const store = new MemoryExecutionOutcomeStore();
  for (const [nonce, expiresAt, connectorId] of rows) {
    await store.begin(nonce, expiresAt, connectorId);
  }
  return store;
}

/** A resolver that answers from a fixed table and throws for unknown nonces. */
function resolverFrom(
  answers: Record<string, StuckOutcomeResolution>,
): StuckOutcomeResolver {
  return {
    async resolve(stuck: StuckExecutionOutcome) {
      const answer = answers[stuck.nonce];
      if (answer === undefined) throw new Error("lookup failed");
      return answer;
    },
  };
}

const NONE = new Map<string, StuckOutcomeResolver>();

describe("reconcileStuckOutcomes (G-125 Part 3)", () => {
  it("reports every stuck row as unresolved when no resolver is registered, and leaves it in flight", async () => {
    const store = await storeWith(["n1", EXPIRED, "stripe"]);

    const report = await reconcileStuckOutcomes({
      store,
      resolvers: NONE,
      now: NOW,
    });

    expect(report.checked).toBe(1);
    expect(report.unresolved.map((row) => row.nonce)).toEqual(["n1"]);
    expect(report.unresolved[0]?.detail).toContain("stripe");
    expect((await store.get("n1"))?.status).toBe("in_flight");
  });

  it("reports a row with no recorded connector as unresolved, never guessing one", async () => {
    const store = await storeWith(["legacy", EXPIRED]);

    const report = await reconcileStuckOutcomes({
      store,
      resolvers: new Map([["stripe", resolverFrom({})]]),
      now: NOW,
    });

    expect(report.unresolved.map((row) => row.nonce)).toEqual(["legacy"]);
    expect((await store.get("legacy"))?.status).toBe("in_flight");
  });

  it("asks only the resolver registered for the row's connector", async () => {
    const store = await storeWith(["n1", EXPIRED, "stripe"]);
    const askedOther: string[] = [];
    const other: StuckOutcomeResolver = {
      async resolve(stuck) {
        askedOther.push(stuck.nonce);
        return { status: "failed", reason: "wrong connector" };
      },
    };

    const report = await reconcileStuckOutcomes({
      store,
      resolvers: new Map([
        ["slack", other],
        [
          "stripe",
          resolverFrom({ n1: { status: "failed", reason: "not executed" } }),
        ],
      ]),
      now: NOW,
    });

    expect(askedOther).toEqual([]);
    expect(report.failed).toEqual(["n1"]);
  });

  it("records a provider-confirmed completion and returns the result on replay", async () => {
    const store = await storeWith(["n1", EXPIRED, "stripe"]);

    const report = await reconcileStuckOutcomes({
      store,
      resolvers: new Map([
        [
          "stripe",
          resolverFrom({ n1: { status: "completed", result: RESULT } }),
        ],
      ]),
      now: NOW,
    });

    expect(report.completed).toEqual(["n1"]);
    expect((await store.get("n1"))?.status).toBe("completed");
  });

  it("records a provider-confirmed non-execution as failed", async () => {
    const store = await storeWith(["n1", EXPIRED, "stripe"]);

    const report = await reconcileStuckOutcomes({
      store,
      resolvers: new Map([
        [
          "stripe",
          resolverFrom({
            n1: { status: "failed", reason: "provider has no record of it" },
          }),
        ],
      ]),
      now: NOW,
    });

    expect(report.failed).toEqual(["n1"]);
    expect(await store.get("n1")).toEqual({
      status: "failed",
      reason: "provider has no record of it",
    });
  });

  it("keeps a resolver's unresolved answer in flight and reports it", async () => {
    const store = await storeWith(["n1", EXPIRED, "stripe"]);

    const report = await reconcileStuckOutcomes({
      store,
      resolvers: new Map([
        [
          "stripe",
          resolverFrom({
            n1: { status: "unresolved", detail: "provider is unavailable" },
          }),
        ],
      ]),
      now: NOW,
    });

    expect(report.unresolved).toEqual([
      expect.objectContaining({
        nonce: "n1",
        detail: "provider is unavailable",
      }),
    ]);
    expect((await store.get("n1"))?.status).toBe("in_flight");
  });

  it("never touches an authorization that has not yet expired", async () => {
    const store = await storeWith(["live", LIVE, "stripe"]);

    const report = await reconcileStuckOutcomes({
      store,
      resolvers: new Map([
        ["stripe", resolverFrom({ live: { status: "failed", reason: "x" } })],
      ]),
      now: NOW,
    });

    expect(report.checked).toBe(0);
    expect((await store.get("live"))?.status).toBe("in_flight");
  });

  it("keeps going when one lookup throws, and reports that row as an error", async () => {
    const store = await storeWith(
      ["bad", EXPIRED, "stripe"],
      ["good", EXPIRED, "stripe"],
    );

    const report = await reconcileStuckOutcomes({
      store,
      resolvers: new Map([
        [
          "stripe",
          resolverFrom({ good: { status: "failed", reason: "not executed" } }),
        ],
      ]),
      now: NOW,
    });

    expect(report.errors.map((error) => error.nonce)).toEqual(["bad"]);
    expect(report.failed).toEqual(["good"]);
    expect((await store.get("bad"))?.status).toBe("in_flight");
  });
});
