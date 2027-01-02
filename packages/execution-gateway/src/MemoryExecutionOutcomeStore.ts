import {
  reviveExecutionResult,
  type ExecutionOutcome,
  type ExecutionOutcomeStore,
  type ExecutionResult,
  type StuckExecutionOutcome,
} from "@parmana/shared";

type Row =
  | {
      readonly status: "in_flight";
      readonly expiresAt: string;
      readonly connectorId?: string;
      readonly businessTransactionId?: string;
    }
  | { readonly status: "completed"; readonly resultJson: string }
  | { readonly status: "failed"; readonly reason: string };

/**
 * In-process ExecutionOutcomeStore for tests. Loses all state on restart,
 * like MemoryNonceStore. Production uses PostgresExecutionOutcomeStore.
 *
 * Results are stored as JSON, as the durable store stores them, so tests see
 * the same round trip production does (for example, executedAt becomes a Date
 * again).
 */
export class MemoryExecutionOutcomeStore implements ExecutionOutcomeStore {
  private readonly rows = new Map<string, Row>();

  async begin(
    nonce: string,
    expiresAt: string,
    connectorId?: string,
    businessTransactionId?: string,
  ): Promise<boolean> {
    if (this.rows.has(nonce)) {
      return false;
    }

    this.rows.set(nonce, {
      status: "in_flight",
      expiresAt,
      ...(connectorId !== undefined ? { connectorId } : {}),
      ...(businessTransactionId !== undefined ? { businessTransactionId } : {}),
    });

    return true;
  }

  async complete(nonce: string, result: ExecutionResult): Promise<void> {
    const row = this.rows.get(nonce);

    if (row?.status !== "in_flight") {
      throw new Error(
        `No in-flight execution outcome recorded for nonce '${nonce}'.`,
      );
    }

    this.rows.set(nonce, {
      status: "completed",
      resultJson: JSON.stringify(result),
    });
  }

  async fail(nonce: string, reason: string): Promise<void> {
    const row = this.rows.get(nonce);

    if (row?.status !== "in_flight") {
      throw new Error(
        `No in-flight execution outcome recorded for nonce '${nonce}'.`,
      );
    }

    this.rows.set(nonce, { status: "failed", reason });
  }

  async abort(nonce: string): Promise<void> {
    if (this.rows.get(nonce)?.status === "in_flight") {
      this.rows.delete(nonce);
    }
  }

  async listStuck(now: Date): Promise<readonly StuckExecutionOutcome[]> {
    const stuck: StuckExecutionOutcome[] = [];

    for (const [nonce, row] of this.rows) {
      if (
        row.status === "in_flight" &&
        Date.parse(row.expiresAt) <= now.getTime()
      ) {
        stuck.push({
          nonce,
          expiresAt: row.expiresAt,
          ...(row.connectorId !== undefined
            ? { connectorId: row.connectorId }
            : {}),
          ...(row.businessTransactionId !== undefined
            ? { businessTransactionId: row.businessTransactionId }
            : {}),
        });
      }
    }

    return stuck;
  }

  async get(nonce: string): Promise<ExecutionOutcome | undefined> {
    const row = this.rows.get(nonce);

    if (row === undefined) {
      return undefined;
    }

    if (row.status === "in_flight") {
      return { status: "in_flight" };
    }

    if (row.status === "failed") {
      return { status: "failed", reason: row.reason };
    }

    return {
      status: "completed",
      result: reviveExecutionResult(JSON.parse(row.resultJson)),
    };
  }
}
