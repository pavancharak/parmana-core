import { describe, expect, it } from "vitest";

import {
  DeferredNonceStore,
  MemoryNonceStore,
  type NonceLedger,
} from "../../src/v2/sourceAnswer.js";

const FUTURE = "2099-01-01T00:00:00.000Z";

/** A ledger that records nothing. A deferred store must not need to write to it. */
function emptyLedger(recorded: string[] = []): NonceLedger {
  return {
    async isConsumed(nonce: string) {
      return recorded.includes(nonce);
    },
  };
}

describe("DeferredNonceStore", () => {
  it("accepts a new nonce and lists it as used", async () => {
    const store = new DeferredNonceStore(emptyLedger());
    expect(await store.consume("n-1", FUTURE)).toBe(true);
    expect(store.used()).toEqual([{ nonce: "n-1", expiresAt: FUTURE }]);
  });

  it("refuses a nonce this decision has already used", async () => {
    const store = new DeferredNonceStore(emptyLedger());
    expect(await store.consume("n-1", FUTURE)).toBe(true);
    expect(await store.consume("n-1", FUTURE)).toBe(false);
    expect(store.used()).toHaveLength(1);
  });

  it("refuses a nonce the ledger already holds, and does not list it as used", async () => {
    const store = new DeferredNonceStore(emptyLedger(["n-old"]));
    expect(await store.consume("n-old", FUTURE)).toBe(false);
    expect(store.used()).toEqual([]);
  });

  it("writes nothing to the ledger: a decision that never commits leaves its nonces unspent", async () => {
    const recorded: string[] = [];
    const store = new DeferredNonceStore(emptyLedger(recorded));
    await store.consume("n-1", FUTURE);
    await store.consume("n-2", FUTURE);
    // The ledger is only ever read, so nothing has been recorded.
    expect(recorded).toEqual([]);
    expect(await emptyLedger(recorded).isConsumed("n-1")).toBe(false);
  });
});

describe("MemoryNonceStore as a ledger", () => {
  it("reports a nonce as consumed only after it is recorded", async () => {
    const memory = new MemoryNonceStore(() => new Date("2026-11-18T09:00:00Z"));
    expect(await memory.isConsumed("n-1")).toBe(false);
    expect(await memory.recordAll([{ nonce: "n-1", expiresAt: FUTURE }])).toBe(
      true,
    );
    expect(await memory.isConsumed("n-1")).toBe(true);
  });

  it("records none of a batch when any nonce in it is already held", async () => {
    const memory = new MemoryNonceStore(() => new Date("2026-11-18T09:00:00Z"));
    await memory.recordAll([{ nonce: "n-1", expiresAt: FUTURE }]);
    expect(
      await memory.recordAll([
        { nonce: "n-2", expiresAt: FUTURE },
        { nonce: "n-1", expiresAt: FUTURE },
      ]),
    ).toBe(false);
    expect(await memory.isConsumed("n-2")).toBe(false);
  });
});
