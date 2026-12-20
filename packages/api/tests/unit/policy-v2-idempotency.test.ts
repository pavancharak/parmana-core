import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import {
  IdempotencyKeyReusedError,
  PolicyV2DecisionService,
  type PolicyV2StateStore,
} from "../../src/policyV2/policyV2Decisions.js";
import { createPolicyV2DecisionsRouter } from "../../src/routes/policy-v2-decisions.js";
import {
  APPROVED_TARGET,
  CAPABILITY,
  FLAGGED,
  NOW,
  approvalRegister,
  approvalServiceFor,
  approvedReviewStore,
  memoryStore,
  serviceFor,
  signedApproval,
} from "../helpers/policy-v2-test-store.js";

/**
 * Idempotency keys for decisions. A key used once returns its stored response on a retry, and
 * records nothing new. The same key with a different request is refused. Keys are scoped to the
 * caller. These run on the in-memory store, which stores keys as Postgres does.
 */

describe("idempotency keys in the decision service", () => {
  it("returns the stored response for a retry with the same key and request, and records nothing new", async () => {
    const store = await approvedReviewStore();
    const service = serviceFor(store);

    const first = await service.decide(FLAGGED, "partner-a", "key-1");
    const retry = await service.decide(FLAGGED, "partner-a", "key-1");

    expect(retry).toEqual(first);
    expect(await store.readEvidence()).toHaveLength(1);
  });

  it("refuses the same key with a different request, and decides nothing", async () => {
    const store = await approvedReviewStore();
    const service = serviceFor(store);
    await service.decide(FLAGGED, "partner-a", "key-2");

    await expect(
      service.decide(
        { ...FLAGGED, target: "invoice-999" },
        "partner-a",
        "key-2",
      ),
    ).rejects.toBeInstanceOf(IdempotencyKeyReusedError);
    expect(await store.readEvidence()).toHaveLength(1);
  });

  it("scopes a key to its caller: another caller's use of the same key decides again", async () => {
    const store = await approvedReviewStore();
    const service = serviceFor(store);

    const a = await service.decide(FLAGGED, "partner-a", "shared-key");
    const b = await service.decide(FLAGGED, "partner-b", "shared-key");

    expect(b.recordId).not.toBe(a.recordId);
    expect(await store.readEvidence()).toHaveLength(2);
  });

  it("without a key, every call is a new decision", async () => {
    const store = await approvedReviewStore();
    const service = serviceFor(store);

    await service.decide(FLAGGED, "partner-a");
    await service.decide(FLAGGED, "partner-a");

    expect(await store.readEvidence()).toHaveLength(2);
  });

  it("a retry of a review decision returns the same review item and opens no second one", async () => {
    const store = await approvedReviewStore();
    const service = serviceFor(store);

    const first = await service.decide(FLAGGED, "partner-a", "key-review");
    const retry = await service.decide(FLAGGED, "partner-a", "key-review");

    expect(retry.reviewId).toBe(first.reviewId);
    const review = await store.load<{ items: { status: string }[] }>("review");
    expect(
      review!.body.items.filter((item) => item.status === "open"),
    ).toHaveLength(1);
  });

  it("a retry of an approval does not spend the approval a second time", async () => {
    const store = memoryStore();
    await store.save("register", approvalRegister().snapshot(), 0);
    const service = approvalServiceFor(store);
    const approval = await signedApproval(9000, "nonce-idem");
    const payment = (transactionId: string) => ({
      capability: CAPABILITY,
      transactionId,
      target: APPROVED_TARGET,
      parameters: {},
      signals: { invoiceAmount: 9000 },
      approvals: { financeApproval: approval },
    });

    const first = await service.decide(payment("tx-1"), "partner-a", "pay-1");
    const retry = await service.decide(payment("tx-1"), "partner-a", "pay-1");
    expect(first.outcome).toBe("APPROVE");
    expect(retry).toEqual(first);

    // A different key for the same approval is refused, because the first decision spent it.
    const spent = await service.decide(payment("tx-2"), "partner-a", "pay-2");
    expect(spent.outcome).toBe("REJECT");
  });

  it("two concurrent requests with one key record one decision and both get its response", async () => {
    const store = await approvedReviewStore();
    const service = serviceFor(store);

    const [first, second] = await Promise.all([
      service.decide(FLAGGED, "partner-a", "race-key"),
      service.decide(FLAGGED, "partner-a", "race-key"),
    ]);

    expect(second).toEqual(first);
    expect(await store.readEvidence()).toHaveLength(1);
  });
});

describe("POST /v2/decisions with an Idempotency-Key header", () => {
  function app(service: PolicyV2DecisionService) {
    const a = express();
    a.use(express.json());
    a.use((req, _res, next) => {
      const caller = req.headers["x-caller"];
      if (typeof caller === "string") req.callerId = caller;
      next();
    });
    a.use("/v2/decisions", createPolicyV2DecisionsRouter(service));
    return a;
  }

  it("answers a retry with the same key from the stored response", async () => {
    const store = await approvedReviewStore();
    const server = app(serviceFor(store));
    const send = () =>
      request(server)
        .post("/v2/decisions")
        .set("x-caller", "partner-a")
        .set("Idempotency-Key", "http-1")
        .send(FLAGGED);

    const first = await send();
    const retry = await send();

    expect(first.status).toBe(200);
    expect(retry.status).toBe(200);
    expect(retry.body).toEqual(first.body);
    expect(await store.readEvidence()).toHaveLength(1);
  });

  it("returns 422 when the key was used for a different request", async () => {
    const store = await approvedReviewStore();
    const server = app(serviceFor(store));
    await request(server)
      .post("/v2/decisions")
      .set("x-caller", "partner-a")
      .set("Idempotency-Key", "http-2")
      .send(FLAGGED);

    const res = await request(server)
      .post("/v2/decisions")
      .set("x-caller", "partner-a")
      .set("Idempotency-Key", "http-2")
      .send({ ...FLAGGED, target: "invoice-other" });

    expect(res.status).toBe(422);
    expect(res.body.error).toBe("idempotency_key_reused");
  });

  it("returns 400 for a key that is empty, too long, or has other characters", async () => {
    const server = app(serviceFor(await approvedReviewStore()));
    for (const key of ["", "has space", "x".repeat(201)]) {
      const res = await request(server)
        .post("/v2/decisions")
        .set("x-caller", "partner-a")
        .set("Idempotency-Key", key)
        .send(FLAGGED);
      expect(res.status, `key ${JSON.stringify(key.slice(0, 12))}`).toBe(400);
    }
  });
});

describe("idempotency key expiry", () => {
  it("holds the stored response for the retention window, then frees the key", async () => {
    const store = await approvedReviewStore();
    let clock = NOW;
    const service = new PolicyV2DecisionService({
      store: store as unknown as PolicyV2StateStore,
      enabledCapabilities: new Set([CAPABILITY]),
      sources: async () => {
        throw new Error("no source");
      },
      now: () => clock,
    });
    const hour = 60 * 60 * 1000;

    const first = await service.decide(FLAGGED, "partner-a", "expiring");

    clock = new Date(NOW.getTime() + 23 * hour);
    const within = await service.decide(FLAGGED, "partner-a", "expiring");
    expect(within).toEqual(first);
    expect(await store.readEvidence()).toHaveLength(1);

    clock = new Date(NOW.getTime() + 25 * hour);
    const after = await service.decide(FLAGGED, "partner-a", "expiring");
    expect(after.recordId).not.toBe(first.recordId);
    expect(await store.readEvidence()).toHaveLength(2);
  });
});
