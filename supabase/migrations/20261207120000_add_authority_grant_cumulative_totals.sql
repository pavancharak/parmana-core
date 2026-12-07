-- =============================================================================
-- Cumulative totals for authority grant caps (gap 3)
--
-- A grant limit may set cumulativeMax: a cap on the running total of one
-- number across every request the grant accepts. This table holds that running
-- total, one row per grant and Intent path. The runtime adds to it inside one
-- transaction that locks the rows, so concurrent requests across processes
-- cannot both pass a cap that only one fits.
--
-- Rows are never deleted by the application. A grant's totals stay after it is
-- revoked or expires, so a later grant with the same id cannot start from zero.
-- =============================================================================

CREATE TABLE IF NOT EXISTS authority_grant_cumulative_totals (
    grant_id TEXT NOT NULL,
    path TEXT NOT NULL,
    total NUMERIC NOT NULL DEFAULT 0 CHECK (total >= 0),
    PRIMARY KEY (grant_id, path)
);

ALTER TABLE authority_grant_cumulative_totals ENABLE ROW LEVEL SECURITY;
