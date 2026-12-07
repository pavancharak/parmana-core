import { describe, expect, it } from "vitest";

import { PolicyAction, type Policy } from "@parmana/policy";
import { AuthorityStatus, type AuthorityGrant } from "@parmana/shared";

import {
  AuthorityGrantEvaluator,
  type AuthorityGrantSource,
  type CumulativeReservation,
} from "../../src/authority/AuthorityGrantEvaluator.js";
import {
  InMemoryCumulativeLedger,
  type CumulativeLedger,
} from "../../src/authority/CumulativeLedger.js";

/**
 * Gap 3: a grant's running total across its released requests. Deciding reads
 * the totals; releasing reserves them. A decision that is never released
 * consumes nothing.
 */

const NOW = new Date("2026-10-11T12:00:00.000Z");

const POLICY: Policy = {
  policyId: "release-goods",
  policyVersion: "1.0.0",
  schemaVersion: "1.0.0",
  requireAuthorityGrant: true,
  rules: [
    {
      id: "always",
      condition: { always: true },
      outcome: { action: PolicyAction.REJECT, reason: "test" },
    },
  ],
};

function grant(limits: AuthorityGrant["limits"]): AuthorityGrant {
  return {
    grantId: "grant-1",
    callerId: "agent-x",
    capability: "erp:release-goods",
    limits,
    validFrom: new Date("2026-10-01T00:00:00.000Z"),
    validUntil: new Date("2026-12-31T00:00:00.000Z"),
    status: "active",
    grantedAt: new Date("2026-10-01T00:00:00.000Z"),
  };
}

function source(g: AuthorityGrant): AuthorityGrantSource {
  return { findActive: async () => g };
}

function evaluator(g: AuthorityGrant, ledger?: CumulativeLedger) {
  return new AuthorityGrantEvaluator(source(g), { now: () => NOW, ledger });
}

function request(parameters: Record<string, unknown>) {
  return {
    policy: POLICY,
    callerId: "agent-x",
    capability: "erp:release-goods",
    intent: { target: "invoices/INV-1", parameters },
  };
}

const CAPPED = grant({ "parameters.amount": { cumulativeMax: 100000 } });

/** Decides, then releases if the decision was authorized. The release is the commit point. */
async function decideAndRelease(
  ev: AuthorityGrantEvaluator,
  parameters: Record<string, unknown>,
) {
  const plan: { reservation?: CumulativeReservation } = {};
  const assessment = await ev.evaluate(request(parameters), plan);
  if (assessment?.status !== AuthorityStatus.AUTHORIZED) {
    return { assessment, released: false as const };
  }
  if (plan.reservation === undefined) {
    return { assessment, released: true as const };
  }
  const reserved = await ev.reserve(plan.reservation);
  return { assessment, released: reserved.ok };
}

describe("cumulative cap on an authority grant", () => {
  it("deciding alone consumes nothing, however many decisions are made", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const ev = evaluator(CAPPED, ledger);

    for (let i = 0; i < 20; i++) {
      const plan: { reservation?: CumulativeReservation } = {};
      const result = await ev.evaluate(request({ amount: 90000 }), plan);
      expect(result?.status).toBe(AuthorityStatus.AUTHORIZED);
      expect(plan.reservation).toEqual({
        grantId: "grant-1",
        entries: [
          {
            path: "parameters.amount",
            amount: 90000,
            cap: 100000,
            window: "grant",
          },
        ],
      });
    }
    expect(ledger.total("grant-1", "parameters.amount")).toBe(0);
  });

  it("released requests add up and the one that would exceed the cap is refused", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const ev = evaluator(CAPPED, ledger);

    expect((await decideAndRelease(ev, { amount: 40000 })).released).toBe(true);
    expect((await decideAndRelease(ev, { amount: 40000 })).released).toBe(true);
    expect((await decideAndRelease(ev, { amount: 20000 })).released).toBe(true);
    expect(ledger.total("grant-1", "parameters.amount")).toBe(100000);

    const refused = await ev.evaluate(request({ amount: 1 }));
    expect(refused?.status).toBe(AuthorityStatus.NOT_AUTHORIZED);
    expect(refused?.reason).toContain("would bring the total to 100001");
  });

  it("splits many valid-looking requests into one capped total (the attack in gap 3)", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const ev = evaluator(CAPPED, ledger);

    let released = 0;
    for (let i = 0; i < 30; i++) {
      if ((await decideAndRelease(ev, { amount: 9000 })).released) released++;
    }
    expect(released).toBe(11); // 11 * 9000 = 99000; the 12th would be 108000
    expect(ledger.total("grant-1", "parameters.amount")).toBe(99000);
  });

  it("a decision that no longer fits at release is refused, and adds nothing", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const ev = evaluator(CAPPED, ledger);

    // Two decisions both fit when decided. Only the first is released.
    const first: { reservation?: CumulativeReservation } = {};
    const second: { reservation?: CumulativeReservation } = {};
    await ev.evaluate(request({ amount: 70000 }), first);
    await ev.evaluate(request({ amount: 70000 }), second);

    expect((await ev.reserve(first.reservation!)).ok).toBe(true);
    const late = await ev.reserve(second.reservation!);
    expect(late.ok).toBe(false);
    expect(ledger.total("grant-1", "parameters.amount")).toBe(70000);
  });

  it("is all or nothing across paths at release", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const g = grant({
      "parameters.amount": { cumulativeMax: 100000 },
      "parameters.fee": { cumulativeMax: 500 },
    });
    const ev = evaluator(g, ledger);

    const plan: { reservation?: CumulativeReservation } = {};
    await ev.evaluate(request({ amount: 10000, fee: 400 }), plan);

    // Another released request takes the fee room first.
    await ledger.reserveAll("grant-1", [
      { path: "parameters.fee", amount: 300, cap: 500, window: "grant" },
    ]);

    const reserved = await ev.reserve(plan.reservation!);
    expect(reserved.ok).toBe(false);
    expect(ledger.total("grant-1", "parameters.amount")).toBe(0);
    expect(ledger.total("grant-1", "parameters.fee")).toBe(300);
  });

  it("release takes back a reservation, and never goes below zero", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const ev = evaluator(CAPPED, ledger);

    const plan: { reservation?: CumulativeReservation } = {};
    await ev.evaluate(request({ amount: 60000 }), plan);
    await ev.reserve(plan.reservation!);
    expect(ledger.total("grant-1", "parameters.amount")).toBe(60000);

    await ev.release(plan.reservation!);
    expect(ledger.total("grant-1", "parameters.amount")).toBe(0);

    await ev.release(plan.reservation!);
    expect(ledger.total("grant-1", "parameters.amount")).toBe(0);
  });

  it("refuses a negative amount, which would lower the total", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const ev = evaluator(CAPPED, ledger);

    await decideAndRelease(ev, { amount: 90000 });
    const result = await ev.evaluate(request({ amount: -80000 }));

    expect(result?.status).toBe(AuthorityStatus.NOT_AUTHORIZED);
    expect(result?.reason).toContain("0 or more");
    expect(ledger.total("grant-1", "parameters.amount")).toBe(90000);
  });

  it("refuses a non-number at a cumulative path", async () => {
    const ev = evaluator(CAPPED, new InMemoryCumulativeLedger());
    const result = await ev.evaluate(request({ amount: "50000" }));
    expect(result?.status).toBe(AuthorityStatus.NOT_AUTHORIZED);
  });

  it("refuses as AUTHORITY_UNCLEAR when no ledger is configured, rather than ignoring the cap", async () => {
    const result = await evaluator(CAPPED).evaluate(request({ amount: 1 }));
    expect(result?.status).toBe(AuthorityStatus.AUTHORITY_UNCLEAR);
    expect(result?.reason).toContain("no cumulative ledger is configured");
  });

  it("refuses as AUTHORITY_UNCLEAR when the ledger cannot be read", async () => {
    const failing: CumulativeLedger = {
      wouldFit: async () => {
        throw new Error("database unavailable");
      },
      reserveAll: async () => {
        throw new Error("unused");
      },
      release: async () => {},
    };
    const result = await evaluator(CAPPED, failing).evaluate(
      request({ amount: 1 }),
    );
    expect(result?.status).toBe(AuthorityStatus.AUTHORITY_UNCLEAR);
    expect(result?.reason).toContain("database unavailable");
  });

  it("a reserve that fails on a broken ledger refuses, and never releases the request", async () => {
    const broken: CumulativeLedger = {
      wouldFit: async () => ({ ok: true }),
      reserveAll: async () => {
        throw new Error("write failed");
      },
      release: async () => {},
    };
    const ev = evaluator(CAPPED, broken);
    const plan: { reservation?: CumulativeReservation } = {};
    await ev.evaluate(request({ amount: 1 }), plan);

    const reserved = await ev.reserve(plan.reservation!);
    expect(reserved.ok).toBe(false);
    expect(reserved.ok === false && reserved.reason).toContain("write failed");
  });

  it("does not touch the ledger for a grant without a cumulative cap", async () => {
    const g = grant({ "parameters.amount": { max: 100000 } });
    const calls: string[] = [];
    const ledger: CumulativeLedger = {
      wouldFit: async () => {
        calls.push("wouldFit");
        return { ok: true };
      },
      reserveAll: async () => {
        calls.push("reserveAll");
        return { ok: true };
      },
      release: async () => {
        calls.push("release");
      },
    };
    const plan: { reservation?: CumulativeReservation } = {};
    const result = await evaluator(g, ledger).evaluate(
      request({ amount: 50000 }),
      plan,
    );
    expect(result?.status).toBe(AuthorityStatus.AUTHORIZED);
    expect(plan.reservation).toBeUndefined();
    expect(calls).toEqual([]);
  });

  it("keeps separate totals for separate grants", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const other = { ...CAPPED, grantId: "grant-2" };
    await decideAndRelease(evaluator(CAPPED, ledger), { amount: 100000 });
    const result = await decideAndRelease(evaluator(other, ledger), {
      amount: 100000,
    });
    expect(result.released).toBe(true);
  });

  it("concurrent releases cannot both pass a cap that only one fits", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const ev = evaluator(CAPPED, ledger);

    // Decide all five first, as concurrent requests would, then release them together.
    const plans = await Promise.all(
      Array.from({ length: 5 }, async () => {
        const plan: { reservation?: CumulativeReservation } = {};
        await ev.evaluate(request({ amount: 60000 }), plan);
        return plan;
      }),
    );
    const results = await Promise.all(
      plans.map((plan) => ev.reserve(plan.reservation!)),
    );

    expect(results.filter((r) => r.ok).length).toBe(1);
    expect(ledger.total("grant-1", "parameters.amount")).toBe(60000);
  });
});

describe("cumulative cap per UTC day (cumulativeWindow: day)", () => {
  function dayEvaluator(clock: { now: Date }, ledger: CumulativeLedger) {
    const g = grant({
      "parameters.amount": { cumulativeMax: 100000, cumulativeWindow: "day" },
    });
    return new AuthorityGrantEvaluator(source(g), {
      now: () => clock.now,
      ledger,
    });
  }

  it("each UTC day has its own total, and the day's total resets at midnight", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const clock = { now: new Date("2026-10-11T10:00:00.000Z") };
    const ev = dayEvaluator(clock, ledger);

    expect((await decideAndRelease(ev, { amount: 100000 })).released).toBe(
      true,
    );
    expect((await decideAndRelease(ev, { amount: 1 })).released).toBe(false);

    clock.now = new Date("2026-10-12T00:00:01.000Z");
    expect((await decideAndRelease(ev, { amount: 100000 })).released).toBe(
      true,
    );

    expect(ledger.total("grant-1", "parameters.amount", "2026-10-11")).toBe(
      100000,
    );
    expect(ledger.total("grant-1", "parameters.amount", "2026-10-12")).toBe(
      100000,
    );
  });

  it("a grant-window cap is unaffected by which day a request falls on", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const clock = { now: new Date("2026-10-11T10:00:00.000Z") };
    const ev = evaluator(CAPPED, ledger);
    expect((await decideAndRelease(ev, { amount: 100000 })).released).toBe(
      true,
    );

    clock.now = new Date("2026-10-12T00:00:01.000Z");
    expect((await decideAndRelease(ev, { amount: 1 })).released).toBe(false);
  });
});
