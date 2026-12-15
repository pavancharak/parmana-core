/**
 * The status of a business transaction, as recorded by transaction status
 * events (decision D23, design sections 3 and 4). OVERRIDDEN is not part of
 * this set (D23 section 7a).
 */
export const TRANSACTION_STATUSES = [
  "RECEIVED",
  "POLICY_EVALUATED",
  "APPROVED",
  "REJECTED",
  "EXECUTING",
  "EXECUTED",
  "FAILED",
  "VERIFIED",
  "EXPIRED",
] as const;

export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

/** The stage that wrote a status event. */
export const TRANSACTION_STATUS_STAGES = [
  "declare",
  "decide",
  "sign",
  "execute",
  "verify",
  "reconcile",
  "expire",
] as const;

export type TransactionStatusStage = (typeof TRANSACTION_STATUS_STAGES)[number];

/**
 * The statuses a transaction may move to from each status (design section 4).
 * A transaction with no events has no status; its only move is to RECEIVED.
 * REJECTED, FAILED, VERIFIED and EXPIRED have no moves.
 */
const ALLOWED_NEXT: Readonly<
  Record<TransactionStatus, readonly TransactionStatus[]>
> = {
  // EXPIRED: a declaration not released within its window (see
  // DECLARATION_MAX_AGE_MS in runtime). Written only from RECEIVED.
  RECEIVED: ["POLICY_EVALUATED", "EXPIRED"],
  POLICY_EVALUATED: ["APPROVED", "REJECTED"],
  // FAILED from APPROVED: a release refused or failed before EXECUTING (for
  // example signing), so nothing reached the connector. The design's section 4
  // table lists this move (owner decision, D23 open point 1).
  APPROVED: ["EXECUTING", "FAILED"],
  EXECUTING: ["EXECUTED", "FAILED"],
  EXECUTED: ["VERIFIED"],
  REJECTED: [],
  FAILED: [],
  VERIFIED: [],
  EXPIRED: [],
};

/** Whether a transaction whose current status is `from` may move to `to`. */
export function isAllowedTransition(
  from: TransactionStatus | null,
  to: TransactionStatus,
): boolean {
  if (from === null) {
    return to === "RECEIVED";
  }
  return ALLOWED_NEXT[from].includes(to);
}
