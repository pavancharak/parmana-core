-- =============================================================================
-- Cumulative totals per window (gap 3, window option)
--
-- A cumulativeMax limit may keep its total per UTC calendar day
-- (cumulativeWindow: "day") as well as over the whole grant ("grant", the
-- default). window_key holds that window: "grant" or a date such as
-- "2026-10-11". Totals never mix windows, so a day's total resets at UTC
-- midnight while the grant's own total is unaffected.
--
-- Existing rows keep the "grant" window they were written under.
-- =============================================================================

ALTER TABLE authority_grant_cumulative_totals
    ADD COLUMN IF NOT EXISTS window_key TEXT NOT NULL DEFAULT 'grant';

ALTER TABLE authority_grant_cumulative_totals
    ALTER COLUMN window_key DROP DEFAULT;

ALTER TABLE authority_grant_cumulative_totals
    DROP CONSTRAINT IF EXISTS authority_grant_cumulative_totals_pkey;

ALTER TABLE authority_grant_cumulative_totals
    ADD PRIMARY KEY (grant_id, path, window_key);
