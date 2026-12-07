import crypto from "node:crypto";

import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PostgresCumulativeLedger } from "../../src/postgres/PostgresCumulativeLedger.js";

import { resolveDatabaseGate } from "../helpers/database-availability.js";

/**
 * Gap 3 on Postgres: a grant's cumulative totals are shared across processes and
 * never exceed the cap. Runs against a real Postgres with the
 * authority_grant_cumulative_totals migration applied. Writes rows under fresh
 * grant ids and never deletes them. Never point it at production.
 */
const databaseConfigured = resolveDatabaseGate(
  "Cumulative authority grant totals on Postgres",
);

describe.skipIf(!databaseConfigured)(
  "cumulative grant totals on Postgres (gap 3)",
  () => {
    let poolA: Pool;
    let poolB: Pool;

    beforeAll(() => {
      const connectionString = process.env.TEST_DATABASE_URL;
      // Two pools stand in for two processes that share one database.
      poolA = new Pool({ connectionString });
      poolB = new Pool({ connectionString });
    });

    afterAll(async () => {
      await poolA.end();
      await poolB.end();
    });

    const grantId = () => `grant-${crypto.randomUUID()}`;

    async function total(id: string, path: string): Promise<number> {
      const result = await poolA.query(
        "SELECT total FROM authority_grant_cumulative_totals WHERE grant_id = $1 AND path = $2",
        [id, path],
      );
      return Number(result.rows[0]?.total ?? 0);
    }

    it("adds up accepted requests and refuses the one that would exceed the cap", async () => {
      const ledger = new PostgresCumulativeLedger(poolA);
      const id = grantId();
      const cap = [{ path: "parameters.amount", amount: 0, cap: 100000 }];

      expect(
        await ledger.reserveAll(id, [{ ...cap[0]!, amount: 90000 }]),
      ).toEqual({ ok: true });
      expect(
        await ledger.reserveAll(id, [{ ...cap[0]!, amount: 20000 }]),
      ).toEqual({
        ok: false,
        path: "parameters.amount",
        wouldBeTotal: 110000,
        cap: 100000,
      });
      expect(await total(id, "parameters.amount")).toBe(90000);
    });

    it("is all or nothing across paths", async () => {
      const ledger = new PostgresCumulativeLedger(poolA);
      const id = grantId();

      const refused = await ledger.reserveAll(id, [
        { path: "parameters.amount", amount: 10000, cap: 100000 },
        { path: "parameters.fee", amount: 600, cap: 500 },
      ]);
      expect(refused.ok).toBe(false);
      expect(await total(id, "parameters.amount")).toBe(0);
      expect(await total(id, "parameters.fee")).toBe(0);
    });

    it("never lets concurrent requests from two processes exceed the cap", async () => {
      const id = grantId();
      const ledgerA = new PostgresCumulativeLedger(poolA);
      const ledgerB = new PostgresCumulativeLedger(poolB);

      // Each request is 9000 against a cap of 100000: exactly 11 fit.
      const results = await Promise.all(
        Array.from({ length: 30 }, (_, i) =>
          (i % 2 === 0 ? ledgerA : ledgerB).reserveAll(id, [
            { path: "parameters.amount", amount: 9000, cap: 100000 },
          ]),
        ),
      );

      expect(results.filter((r) => r.ok).length).toBe(11);
      expect(await total(id, "parameters.amount")).toBe(99000);
    });

    it("does not deadlock when requests lock two paths concurrently", async () => {
      const id = grantId();
      const ledgerA = new PostgresCumulativeLedger(poolA);
      const ledgerB = new PostgresCumulativeLedger(poolB);

      const entries = [
        { path: "parameters.amount", amount: 1, cap: 1000 },
        { path: "parameters.fee", amount: 1, cap: 1000 },
      ];
      // Reversed order in the input must not change the lock order.
      const reversed = [...entries].reverse();

      const results = await Promise.all(
        Array.from({ length: 40 }, (_, i) =>
          (i % 2 === 0 ? ledgerA : ledgerB).reserveAll(
            id,
            i % 3 === 0 ? reversed : entries,
          ),
        ),
      );

      expect(results.every((r) => r.ok)).toBe(true);
      expect(await total(id, "parameters.amount")).toBe(40);
      expect(await total(id, "parameters.fee")).toBe(40);
    });

    it("wouldFit reads without consuming, and release takes back and never goes below zero", async () => {
      const ledger = new PostgresCumulativeLedger(poolA);
      const id = grantId();
      const entry = { path: "parameters.amount", amount: 60000, cap: 100000 };

      for (let i = 0; i < 5; i++) {
        expect(await ledger.wouldFit(id, [entry])).toEqual({ ok: true });
      }
      expect(await total(id, "parameters.amount")).toBe(0);

      await ledger.reserveAll(id, [entry]);
      expect(await ledger.wouldFit(id, [entry])).toEqual({
        ok: false,
        path: "parameters.amount",
        wouldBeTotal: 120000,
        cap: 100000,
      });

      await ledger.release(id, [entry]);
      expect(await total(id, "parameters.amount")).toBe(0);
      await ledger.release(id, [entry]);
      expect(await total(id, "parameters.amount")).toBe(0);
    });

    it("keeps totals separate per grant", async () => {
      const ledger = new PostgresCumulativeLedger(poolA);
      const first = grantId();
      const second = grantId();

      await ledger.reserveAll(first, [
        { path: "parameters.amount", amount: 100000, cap: 100000 },
      ]);
      expect(
        await ledger.reserveAll(second, [
          { path: "parameters.amount", amount: 100000, cap: 100000 },
        ]),
      ).toEqual({ ok: true });
    });
  },
);
