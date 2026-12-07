import { describe, expect, it } from "vitest";

import { PolicyAction, type Policy } from "@parmana/policy";
import { AuthorityStatus, type AuthorityGrant } from "@parmana/shared";

import {
  AuthorityGrantEvaluator,
  type AuthorityGrantSource,
} from "../../src/authority/AuthorityGrantEvaluator.js";
import {
  InMemoryCumulativeLedger,
  type CumulativeLedger,
} from "../../src/authority/CumulativeLedger.js";

/** Gap 3: a grant's running total across its accepted requests, not only each request. */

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

function evaluator(
  g: AuthorityGrant,
  ledger?: CumulativeLedger,
): AuthorityGrantEvaluator {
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

describe("cumulative cap on an authority grant", () => {
  it("accepts requests while the running total stays within the cap", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const ev = evaluator(CAPPED, ledger);

    for (const amount of [40000, 40000, 20000]) {
      const result = await ev.evaluate(request({ amount }));
      expect(result?.status).toBe(AuthorityStatus.AUTHORIZED);
    }
    expect(ledger.total("grant-1", "parameters.amount")).toBe(100000);
  });

  it("refuses the request that would take the total above the cap, and adds nothing", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const ev = evaluator(CAPPED, ledger);

    await ev.evaluate(request({ amount: 90000 }));
    const refused = await ev.evaluate(request({ amount: 20000 }));

    expect(refused?.status).toBe(AuthorityStatus.NOT_AUTHORIZED);
    expect(refused?.reason).toContain("would bring the total to 110000");
    expect(refused?.reason).toContain("cumulative cap 100000");
    expect(ledger.total("grant-1", "parameters.amount")).toBe(90000);
  });

  it("splits many valid-looking requests into one capped total (the attack in gap 3)", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const ev = evaluator(CAPPED, ledger);

    // Each request is well under any per-request limit. Only the total stops it.
    let authorized = 0;
    for (let i = 0; i < 30; i++) {
      const result = await ev.evaluate(request({ amount: 9000 }));
      if (result?.status === AuthorityStatus.AUTHORIZED) authorized++;
    }
    expect(authorized).toBe(11); // 11 * 9000 = 99000; the 12th would be 108000
    expect(ledger.total("grant-1", "parameters.amount")).toBe(99000);
  });

  it("is all or nothing across paths: a breach on one adds nothing to the other", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const g = grant({
      "parameters.amount": { cumulativeMax: 100000 },
      "parameters.fee": { cumulativeMax: 500 },
    });
    const ev = evaluator(g, ledger);

    const refused = await ev.evaluate(
      request({ amount: 10000, fee: 600 }),
    );
    expect(refused?.status).toBe(AuthorityStatus.NOT_AUTHORIZED);
    expect(refused?.reason).toContain("parameters.fee");
    expect(ledger.total("grant-1", "parameters.amount")).toBe(0);
    expect(ledger.total("grant-1", "parameters.fee")).toBe(0);
  });

  it("refuses a negative amount, which would lower the total", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const ev = evaluator(CAPPED, ledger);

    await ev.evaluate(request({ amount: 90000 }));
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
    const result = await evaluator(CAPPED).evaluate(
      request({ amount: 1 }),
    );
    expect(result?.status).toBe(AuthorityStatus.AUTHORITY_UNCLEAR);
    expect(result?.reason).toContain("no cumulative ledger is configured");
  });

  it("refuses as AUTHORITY_UNCLEAR when the ledger fails, and never authorizes", async () => {
    const failing: CumulativeLedger = {
      reserveAll: async () => {
        throw new Error("database unavailable");
      },
    };
    const result = await evaluator(CAPPED, failing).evaluate(
      request({ amount: 1 }),
    );
    expect(result?.status).toBe(AuthorityStatus.AUTHORITY_UNCLEAR);
    expect(result?.reason).toContain("database unavailable");
  });

  it("does not touch the ledger for a grant without a cumulative cap", async () => {
    const g = grant({ "parameters.amount": { max: 100000 } });
    const calls: string[] = [];
    const ledger: CumulativeLedger = {
      reserveAll: async (grantId) => {
        calls.push(grantId);
        return { ok: true };
      },
    };
    const result = await evaluator(g, ledger).evaluate(
      request({ amount: 50000 }),
    );
    expect(result?.status).toBe(AuthorityStatus.AUTHORIZED);
    expect(calls).toEqual([]);
  });

  it("keeps separate totals for separate grants", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const other = { ...CAPPED, grantId: "grant-2" };
    await evaluator(CAPPED, ledger).evaluate(request({ amount: 100000 }));
    const result = await evaluator(other, ledger).evaluate(
      request({ amount: 100000 }),
    );
    expect(result?.status).toBe(AuthorityStatus.AUTHORIZED);
  });

  it("concurrent requests cannot both pass a cap that only one fits", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const ev = evaluator(CAPPED, ledger);

    const results = await Promise.all(
      Array.from({ length: 5 }, () => ev.evaluate(request({ amount: 60000 }))),
    );
    const authorized = results.filter(
      (r) => r?.status === AuthorityStatus.AUTHORIZED,
    ).length;
    expect(authorized).toBe(1);
    expect(ledger.total("grant-1", "parameters.amount")).toBe(60000);
  });
});
