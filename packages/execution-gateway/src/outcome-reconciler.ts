import type {
  ExecutionOutcomeStore,
  ExecutionResult,
  StuckExecutionOutcome,
  StuckOutcomeSettlement,
} from "@parmana/shared";

/**
 * What a resolver found out about one stuck execution.
 *
 * - `completed`: the external system confirms the action happened, and gives
 *   the result. The row is recorded as completed.
 * - `failed`: the external system confirms the action did not happen. The row
 *   is recorded as failed.
 * - `unresolved`: the resolver cannot prove either. The row stays `in_flight`
 *   and is reported for a person to check. This is the only safe answer when
 *   the outcome is not known.
 */
export type StuckOutcomeResolution =
  | { readonly status: "completed"; readonly result: ExecutionResult }
  | { readonly status: "failed"; readonly reason: string }
  | { readonly status: "unresolved"; readonly detail: string };

/**
 * Asks the external system what happened to one stuck execution (G-125
 * Part 3). A connector whose provider can be queried by authorization id
 * implements this and is registered under its connector id. A resolver must
 * not guess: it returns `unresolved` unless the provider confirms the outcome.
 * It must not repeat the action.
 */
export interface StuckOutcomeResolver {
  resolve(stuck: StuckExecutionOutcome): Promise<StuckOutcomeResolution>;
}

/** One stuck execution the reconciler could not settle. */
export interface UnresolvedOutcome {
  readonly nonce: string;
  readonly expiresAt: string;
  readonly connectorId?: string;
  readonly detail: string;
}

export interface ReconciliationReport {
  readonly checked: number;
  readonly completed: readonly string[];
  readonly failed: readonly string[];
  readonly unresolved: readonly UnresolvedOutcome[];
  readonly errors: readonly {
    readonly nonce: string;
    readonly message: string;
  }[];
}

/**
 * Settles the stuck executions the resolvers can prove, and reports the rest.
 *
 * Only rows whose authorization has expired are considered, because a retry
 * can no longer arrive for them. A row is routed to the resolver registered
 * for its connector id. A row with no connector id, or with no registered
 * resolver, is reported as unresolved. A row that changed between the list and
 * the write is reported as an error, never overwritten, and one failing row
 * does not stop the others.
 */
export async function reconcileStuckOutcomes(options: {
  readonly store: ExecutionOutcomeStore;
  readonly resolvers: ReadonlyMap<string, StuckOutcomeResolver>;
  readonly now: Date;
  /**
   * Applies a settled outcome to the execution it belongs to (D45 step 4):
   * attaches the evidence and completes or fails the execution. It runs before
   * the outcome store is written, so a failure leaves the row in flight and the
   * next run retries. It must be idempotent for that reason.
   */
  readonly onSettled?: (
    row: StuckExecutionOutcome,
    settlement: StuckOutcomeSettlement,
  ) => Promise<void>;
}): Promise<ReconciliationReport> {
  const stuck = await options.store.listStuck(options.now);

  const completed: string[] = [];
  const failed: string[] = [];
  const unresolved: UnresolvedOutcome[] = [];
  const errors: { nonce: string; message: string }[] = [];

  for (const row of stuck) {
    const resolver =
      row.connectorId !== undefined
        ? options.resolvers.get(row.connectorId)
        : undefined;

    if (resolver === undefined) {
      unresolved.push({
        nonce: row.nonce,
        expiresAt: row.expiresAt,
        ...(row.connectorId !== undefined
          ? { connectorId: row.connectorId }
          : {}),
        detail:
          row.connectorId === undefined
            ? "The row does not record the connector it ran on."
            : `No outcome resolver is registered for connector "${row.connectorId}".`,
      });
      continue;
    }

    try {
      const resolution = await resolver.resolve(row);

      if (
        options.onSettled !== undefined &&
        (resolution.status === "completed" || resolution.status === "failed")
      ) {
        if (row.businessTransactionId === undefined) {
          unresolved.push({
            nonce: row.nonce,
            expiresAt: row.expiresAt,
            ...(row.connectorId !== undefined
              ? { connectorId: row.connectorId }
              : {}),
            detail:
              "The row predates business transaction recording, so its execution cannot be settled automatically.",
          });
          continue;
        }

        await options.onSettled(row, resolution);
      }

      if (resolution.status === "completed") {
        await options.store.complete(row.nonce, resolution.result);
        completed.push(row.nonce);
      } else if (resolution.status === "failed") {
        await options.store.fail(row.nonce, resolution.reason);
        failed.push(row.nonce);
      } else {
        unresolved.push({
          nonce: row.nonce,
          expiresAt: row.expiresAt,
          ...(row.connectorId !== undefined
            ? { connectorId: row.connectorId }
            : {}),
          detail: resolution.detail,
        });
      }
    } catch (error) {
      errors.push({
        nonce: row.nonce,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    checked: stuck.length,
    completed,
    failed,
    unresolved,
    errors,
  };
}
