import {
  reconcileStuckOutcomes,
  type ReconciliationReport,
  type StuckOutcomeResolver,
} from "@parmana/execution-gateway";
import type {
  ExecutionOutcomeStore,
  StuckExecutionOutcome,
  StuckOutcomeSettlement,
} from "@parmana/shared";

/** Applies a settled outcome to its execution (D45 step 4). */
export type OutcomeSettledHandler = (
  row: StuckExecutionOutcome,
  settlement: StuckOutcomeSettlement,
) => Promise<void>;

/** The most nonces written to one log line, so a backlog cannot flood the log. */
const MAX_LOGGED_NONCES = 50;

/**
 * How often stuck executions are reconciled, in seconds, from
 * PARMANA_OUTCOME_RECONCILE_SECONDS. Unset means 300. 0 turns the reconciler
 * off. Otherwise it must be a whole number from 30 to 86400.
 */
export function outcomeReconcileSecondsFrom(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const raw = env.PARMANA_OUTCOME_RECONCILE_SECONDS;

  if (raw === undefined || raw.trim() === "") {
    return 300;
  }

  const seconds = Number(raw);

  if (seconds === 0) {
    return 0;
  }

  if (!Number.isInteger(seconds) || seconds < 30 || seconds > 86_400) {
    throw new Error(
      `PARMANA_OUTCOME_RECONCILE_SECONDS must be 0 (off) or a whole number from 30 to 86400, got "${raw}".`,
    );
  }

  return seconds;
}

/**
 * Writes the report to the log. Unresolved rows are the important case: each
 * is an execution whose outcome nobody has confirmed, so it is logged as a
 * warning with the nonces (opaque tokens, not personal data) for a person to
 * check. Nothing is retried automatically.
 */
export function logReconciliationReport(report: ReconciliationReport): void {
  if (report.unresolved.length > 0) {
    console.warn({
      event: "outcome_reconcile_unresolved",
      count: report.unresolved.length,
      nonces: report.unresolved
        .slice(0, MAX_LOGGED_NONCES)
        .map((row) => row.nonce),
      truncated: report.unresolved.length > MAX_LOGGED_NONCES,
      connectors: [
        ...new Set(
          report.unresolved.map((row) => row.connectorId ?? "(unrecorded)"),
        ),
      ],
    });
  }

  if (report.completed.length > 0 || report.failed.length > 0) {
    console.info({
      event: "outcome_reconcile_settled",
      completed: report.completed.length,
      failed: report.failed.length,
    });
  }

  if (report.errors.length > 0) {
    console.error({
      event: "outcome_reconcile_errors",
      count: report.errors.length,
      nonces: report.errors.slice(0, MAX_LOGGED_NONCES).map((row) => row.nonce),
    });
  }
}

/**
 * Starts the timer that reconciles stuck executions (G-125 Part 3). A run that
 * is still going when the next tick comes is skipped, so runs never overlap.
 * The timer is unref'd, and the caller clears it on shutdown.
 *
 * Returns undefined when the reconciler is turned off with 0.
 */
export function startOutcomeReconciler(
  store: ExecutionOutcomeStore,
  resolvers: ReadonlyMap<string, StuckOutcomeResolver>,
  env: NodeJS.ProcessEnv = process.env,
  onError: (error: unknown) => void = (error) => {
    console.error("Outcome reconciliation failed.", error);
  },
  onSettled?: OutcomeSettledHandler,
): ReturnType<typeof setInterval> | undefined {
  const seconds = outcomeReconcileSecondsFrom(env);

  if (seconds === 0) {
    return undefined;
  }

  let running = false;

  const timer = setInterval(() => {
    if (running) return;

    running = true;
    reconcileStuckOutcomes({
      store,
      resolvers,
      now: new Date(),
      ...(onSettled !== undefined ? { onSettled } : {}),
    })
      .then(logReconciliationReport)
      .catch(onError)
      .finally(() => {
        running = false;
      });
  }, seconds * 1000);

  timer.unref?.();

  return timer;
}
