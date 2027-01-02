import crypto from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { PostgresBusinessTransactionRepository } from "../../src/postgres/PostgresBusinessTransactionRepository.js";
import { PostgresExecutionTrustRecordRepository } from "../../src/postgres/PostgresExecutionTrustRecordRepository.js";
import { PostgresPoolFactory } from "../../src/postgres/PostgresPoolFactory.js";

import { resolveDatabaseGate } from "../helpers/database-availability.js";

import { buildBusinessTransaction } from "../fixtures/multi-item-trust-record.js";

const databaseConfigured = resolveDatabaseGate(
  "Postgres execution evidence outcome spend sum",
);

/**
 * Live-database check for the spend query (D45 step 2). It counts an execution only
 * when its outcome is success, and falls back to the boolean success for records made
 * before D45. Each run uses a fresh action name and transaction, so it does not read
 * rows from other runs, and it deletes the rows it created when it finishes.
 */
describe.skipIf(!databaseConfigured)(
  "PostgresExecutionTrustRecordRepository spend sum reads the evidence outcome",
  () => {
    const pool = databaseConfigured ? PostgresPoolFactory.create() : undefined;
    const createdTransactionIds: string[] = [];
    const createdActions: string[] = [];

    afterAll(async () => {
      if (!pool) return;

      for (const action of createdActions) {
        await pool.query(
          `DELETE FROM executions WHERE execution_json->'evidence'->>'action' = $1`,
          [action],
        );
      }

      for (const transactionId of createdTransactionIds) {
        await pool.query(
          `DELETE FROM business_transactions bt
           WHERE bt.business_transaction_id = $1
             AND NOT EXISTS (
               SELECT 1 FROM executions e
               WHERE e.business_transaction_id = bt.business_transaction_id
             )`,
          [transactionId],
        );
      }

      await pool.end();
    });

    it("counts success outcomes and pre-D45 true booleans, and nothing else", async () => {
      if (!pool)
        throw new Error("database gate is open but no pool was created");

      const businessTransactions = new PostgresBusinessTransactionRepository(
        pool,
      );
      const repository = new PostgresExecutionTrustRecordRepository(pool);

      const transaction = buildBusinessTransaction(crypto.randomUUID());
      createdTransactionIds.push(transaction.businessTransactionId);
      await businessTransactions.create(transaction);

      const action = `outcome-sum-${crypto.randomUUID()}`;
      createdActions.push(action);
      const at = new Date("2026-10-11T12:00:00.000Z");

      const evidence = (extra: Record<string, unknown>) => ({
        businessTransactionId: transaction.businessTransactionId,
        action,
        target: "invoices/INV-1",
        parameters: { amount: 100 },
        executedAt: at.toISOString(),
        ...extra,
      });

      const rows: Record<string, unknown>[] = [
        { success: true },
        { success: false },
        { success: true, outcome: "success" },
        { success: false, outcome: "unknown" },
        { success: true, outcome: "failed" },
      ];

      for (const row of rows) {
        await pool.query(
          `INSERT INTO executions (execution_id, business_transaction_id, execution_json, created_at)
           VALUES ($1, $2, $3::jsonb, $4)`,
          [
            crypto.randomUUID(),
            transaction.businessTransactionId,
            JSON.stringify({ status: "COMPLETED", evidence: evidence(row) }),
            at.toISOString(),
          ],
        );
      }

      // Counted: pre-D45 success: true (100) and explicit success (100). Not counted:
      // pre-D45 false, unknown, and an explicit failed that contradicts its boolean.
      const total = await repository.sumSuccessfulExecutionAmounts(
        action,
        "amount",
        new Date("2026-10-01T00:00:00.000Z"),
        new Date("2026-11-01T00:00:00.000Z"),
      );

      expect(total).toBe(200);
    });
  },
);
