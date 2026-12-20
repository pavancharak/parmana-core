import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import type {
  TransactionStatusEvent,
  TransactionStatusEventRepository,
} from "@parmana/shared";
import {
  MemoryApprovalNonceLedger,
  MemoryTransactionStatusEventRepository,
} from "@parmana/storage";

import {
  DECLARATION_MAX_AGE_MS,
  TransactionStatusRecorder,
} from "../../src/services/TransactionStatusRecorder.js";

const NOW = new Date("2026-12-15T12:00:00.000Z");
const STALE = new Date(NOW.getTime() - DECLARATION_MAX_AGE_MS - 1_000);
const FRESH = new Date(NOW.getTime() - 60 * 60 * 1000);

function newRepo(): MemoryTransactionStatusEventRepository {
  return new MemoryTransactionStatusEventRepository(
    async () => true,
    new MemoryApprovalNonceLedger(),
  );
}

async function declare(
  repo: TransactionStatusEventRepository,
  businessTransactionId: string,
  at: Date,
): Promise<void> {
  await repo.append({
    eventId: randomUUID(),
    businessTransactionId,
    from: null,
    to: "RECEIVED",
    stage: "declare",
    occurredAt: at,
  });
}

async function moveOn(
  repo: TransactionStatusEventRepository,
  businessTransactionId: string,
): Promise<void> {
  await repo.append({
    eventId: randomUUID(),
    businessTransactionId,
    from: "RECEIVED",
    to: "POLICY_EVALUATED",
    stage: "decide",
    occurredAt: NOW,
  });
}

function recorderFor(repo: TransactionStatusEventRepository) {
  return new TransactionStatusRecorder(repo, () => NOW);
}

describe("declaration expiry", () => {
  it("leaves a declaration inside the window alone", async () => {
    const repo = newRepo();
    await declare(repo, "btx-fresh", FRESH);

    const expired = await recorderFor(repo).expireIfStale("btx-fresh");

    expect(expired).toBe(false);
    expect((await repo.current("btx-fresh"))?.status).toBe("RECEIVED");
  });

  it("treats a declaration exactly at the window's edge as not yet expired", async () => {
    const repo = newRepo();
    await declare(
      repo,
      "btx-edge",
      new Date(NOW.getTime() - DECLARATION_MAX_AGE_MS),
    );

    expect(await recorderFor(repo).expireIfStale("btx-edge")).toBe(false);
  });

  it("expires an old declaration, with an expire-stage event and a reason", async () => {
    const repo = newRepo();
    await declare(repo, "btx-stale", STALE);

    expect(await recorderFor(repo).expireIfStale("btx-stale")).toBe(true);

    const current = await repo.current("btx-stale");
    expect(current?.status).toBe("EXPIRED");
    expect(current?.stage).toBe("expire");
    expect(current?.reason).toContain(String(DECLARATION_MAX_AGE_MS));
  });

  it("is idempotent: a second call reports expired and writes nothing", async () => {
    const repo = newRepo();
    await declare(repo, "btx-twice", STALE);
    const recorder = recorderFor(repo);

    await recorder.expireIfStale("btx-twice");
    expect(await recorder.expireIfStale("btx-twice")).toBe(true);

    expect(await repo.history("btx-twice")).toHaveLength(2);
  });

  it("does not expire a declaration that has already been released", async () => {
    const repo = newRepo();
    await declare(repo, "btx-released", STALE);
    await moveOn(repo, "btx-released");

    expect(await recorderFor(repo).expireIfStale("btx-released")).toBe(false);
    expect((await repo.current("btx-released"))?.status).toBe(
      "POLICY_EVALUATED",
    );
  });

  it("does not overwrite a release that starts between the read and the write", async () => {
    const repo = newRepo();
    await declare(repo, "btx-race", STALE);
    await moveOn(repo, "btx-race");

    // The read sees the stale RECEIVED event, as if the release had not yet
    // started. The write then runs against the real, later status.
    let firstRead = true;
    const racing: TransactionStatusEventRepository = {
      append: (input) => repo.append(input),
      current: async (id) => {
        if (firstRead) {
          firstRead = false;
          return (await repo.history(id))[0] as TransactionStatusEvent;
        }
        return repo.current(id);
      },
      history: (id) => repo.history(id),
      declaredBefore: (cutoff, limit) => repo.declaredBefore(cutoff, limit),
    };

    expect(await recorderFor(racing).expireIfStale("btx-race")).toBe(false);
    expect((await repo.current("btx-race"))?.status).toBe("POLICY_EVALUATED");
  });

  it("sweeps only stale declarations, oldest first, and counts what it expired", async () => {
    const repo = newRepo();
    await declare(repo, "btx-old", new Date(STALE.getTime() - 60_000));
    await declare(repo, "btx-stale", STALE);
    await declare(repo, "btx-fresh", FRESH);
    await declare(repo, "btx-moved", STALE);
    await moveOn(repo, "btx-moved");

    const expired = await recorderFor(repo).expireStale(10);

    expect(expired).toBe(2);
    expect((await repo.current("btx-old"))?.status).toBe("EXPIRED");
    expect((await repo.current("btx-stale"))?.status).toBe("EXPIRED");
    expect((await repo.current("btx-fresh"))?.status).toBe("RECEIVED");
    expect((await repo.current("btx-moved"))?.status).toBe("POLICY_EVALUATED");
  });

  it("respects the sweep limit, expiring the oldest first", async () => {
    const repo = newRepo();
    await declare(repo, "btx-oldest", new Date(STALE.getTime() - 60_000));
    await declare(repo, "btx-newer", STALE);

    expect(await recorderFor(repo).expireStale(1)).toBe(1);
    expect((await repo.current("btx-oldest"))?.status).toBe("EXPIRED");
    expect((await repo.current("btx-newer"))?.status).toBe("RECEIVED");
  });

  it("writes nothing when no declaration is stale", async () => {
    const repo = newRepo();
    await declare(repo, "btx-fresh", FRESH);

    expect(await recorderFor(repo).expireStale(10)).toBe(0);
    expect(await repo.history("btx-fresh")).toHaveLength(1);
  });

  it("refuses any further move from EXPIRED", async () => {
    const repo = newRepo();
    await declare(repo, "btx-final", STALE);
    await recorderFor(repo).expireIfStale("btx-final");

    await expect(
      repo.append({
        eventId: randomUUID(),
        businessTransactionId: "btx-final",
        from: "EXPIRED",
        to: "POLICY_EVALUATED",
        stage: "decide",
        occurredAt: NOW,
      }),
    ).rejects.toThrow();
  });
});
