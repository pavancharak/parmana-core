-- =============================================================================
-- Execution outcome: record the connector each in-flight execution ran on
-- (G-125 Part 3, docs/internal/VERIFICATION-GAPS.md)
-- =============================================================================
--
-- The outcome reconciler settles a stuck execution by asking the connector
-- that ran it what happened. Without this column the reconciler cannot tell
-- which connector to ask. Nullable: rows written before this migration have no
-- connector, and the reconciler reports them for a person to check.
--
-- Additive and non-destructive. No row is rewritten.

ALTER TABLE execution_outcomes
    ADD COLUMN IF NOT EXISTS connector_id TEXT;

-- The reconciler lists in-flight rows by expiry. A partial index keeps that
-- query on the rows that matter, and stays small as completed rows accumulate.
CREATE INDEX IF NOT EXISTS execution_outcomes_in_flight_expiry_idx
    ON execution_outcomes (expires_at)
    WHERE status = 'in_flight';
