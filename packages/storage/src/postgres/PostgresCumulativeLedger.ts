import type { Pool, PoolClient } from "pg";
import type {
  CumulativeEntry,
  CumulativeLedger,
  CumulativeReserveResult,
} from "@parmana/shared";

/**
 * Shared running totals for cumulativeMax authority grant limits (gap 3),
 * in PostgreSQL. Every process that decides requests for the same grants shares
 * one table, so the cap holds across instances.
 *
 * reserveAll runs in one transaction:
 * - every row is created if missing (INSERT ... ON CONFLICT DO NOTHING),
 * - each total is raised only if it stays within its cap. The check is in the
 *   UPDATE's WHERE clause, so the database makes it under the row lock,
 * - rows are taken in path order, so two requests cannot lock the same rows in
 *   opposite orders and deadlock,
 * - if any path would exceed its cap, the transaction is rolled back and nothing
 *   is added to any path.
 *
 * A database error rolls back and is rethrown. The caller refuses the request
 * (AUTHORITY_UNCLEAR), so a failure never lets a request through.
 */
export class PostgresCumulativeLedger implements CumulativeLedger {
  constructor(private readonly pool: Pool) {}

  /**
   * Reads only. Advisory: a concurrent request may take the room first, so
   * reserveAll at release time is the decision that counts.
   */
  async wouldFit(
    grantId: string,
    entries: readonly CumulativeEntry[],
  ): Promise<CumulativeReserveResult> {
    for (const entry of entries) {
      const result = await this.pool.query(READ_TOTAL_SQL, [
        grantId,
        entry.path,
        entry.window,
      ]);
      const current = Number(result.rows[0]?.total ?? 0);
      const wouldBeTotal = current + entry.amount;
      if (wouldBeTotal > entry.cap) {
        return {
          ok: false,
          path: entry.path,
          wouldBeTotal,
          cap: entry.cap,
        };
      }
    }
    return { ok: true };
  }

  /**
   * Takes back reserved entries in one transaction, in path order, never below
   * zero. Rethrows a database error: a failed release leaves budget in use,
   * which is the strict side.
   */
  async release(
    grantId: string,
    entries: readonly CumulativeEntry[],
  ): Promise<void> {
    const ordered = [...entries].sort((a, b) =>
      a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
    );
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      for (const entry of ordered) {
        await client.query(RELEASE_TOTAL_SQL, [
          grantId,
          entry.path,
          entry.window,
          entry.amount,
        ]);
      }
      await client.query("COMMIT");
    } catch (error) {
      await rollbackQuietly(client);
      throw error;
    } finally {
      client.release();
    }
  }

  async reserveAll(
    grantId: string,
    entries: readonly CumulativeEntry[],
  ): Promise<CumulativeReserveResult> {
    const ordered = [...entries].sort((a, b) =>
      a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
    );

    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");

      for (const entry of ordered) {
        await client.query(INSERT_TOTAL_SQL, [
          grantId,
          entry.path,
          entry.window,
        ]);

        const raised = await client.query(RAISE_TOTAL_SQL, [
          grantId,
          entry.path,
          entry.window,
          entry.amount,
          entry.cap,
        ]);

        if ((raised.rowCount ?? 0) === 0) {
          const current = await client.query(READ_TOTAL_SQL, [
            grantId,
            entry.path,
            entry.window,
          ]);
          const currentTotal = Number(current.rows[0]?.total ?? 0);
          await client.query("ROLLBACK");
          return {
            ok: false,
            path: entry.path,
            wouldBeTotal: currentTotal + entry.amount,
            cap: entry.cap,
          };
        }
      }

      await client.query("COMMIT");
      return { ok: true };
    } catch (error) {
      await rollbackQuietly(client);
      throw error;
    } finally {
      client.release();
    }
  }
}

const INSERT_TOTAL_SQL = `
  INSERT INTO authority_grant_cumulative_totals (grant_id, path, window_key, total)
  VALUES ($1, $2, $3, 0)
  ON CONFLICT (grant_id, path, window_key) DO NOTHING
`;

const RAISE_TOTAL_SQL = `
  UPDATE authority_grant_cumulative_totals
  SET total = total + $4
  WHERE grant_id = $1 AND path = $2 AND window_key = $3 AND total + $4 <= $5
`;

const RELEASE_TOTAL_SQL = `
  UPDATE authority_grant_cumulative_totals
  SET total = GREATEST(total - $4, 0)
  WHERE grant_id = $1 AND path = $2 AND window_key = $3
`;

const READ_TOTAL_SQL = `
  SELECT total FROM authority_grant_cumulative_totals
  WHERE grant_id = $1 AND path = $2 AND window_key = $3
`;

async function rollbackQuietly(client: PoolClient): Promise<void> {
  try {
    await client.query("ROLLBACK");
  } catch {
    // The original error is the one to report. A failed rollback ends the
    // connection, and the pool discards it.
  }
}
