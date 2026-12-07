/**
 * Running totals for cumulativeMax limits on authority grants (gap 3).
 *
 * The interface and the in-memory implementation live in @parmana/shared, so
 * storage can provide the shared Postgres ledger without depending on the
 * runtime. This module re-exports them for the runtime's own imports.
 *
 * Without a ledger, a request under a cumulative cap is refused as
 * AUTHORITY_UNCLEAR. A ledger shared across processes must make reserveAll one
 * atomic write to shared storage.
 */

export {
  InMemoryCumulativeLedger,
  type CumulativeEntry,
  type CumulativeLedger,
  type CumulativeReserveResult,
} from "@parmana/shared";
