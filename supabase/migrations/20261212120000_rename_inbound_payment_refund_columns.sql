-- Generic vocabulary for inbound decisions and outcomes (domain-agnostic
-- release). payment_id becomes subject_id; refund_id becomes completion_id;
-- the outcome status "refunded" becomes "completed". Nothing is deployed yet,
-- so no data is migrated beyond the status rename.
--
-- Each rename runs only when the old column is still there and the new one is
-- not. A database that already has the new names (a change made before this
-- migration was recorded) is left as it is, and a re-run does nothing. The
-- status steps below are also safe to run twice.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'inbound_decisions'
                AND column_name = 'payment_id')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_schema = 'public' AND table_name = 'inbound_decisions'
                        AND column_name = 'subject_id') THEN
    ALTER TABLE inbound_decisions RENAME COLUMN payment_id TO subject_id;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'inbound_outcomes'
                AND column_name = 'payment_id')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_schema = 'public' AND table_name = 'inbound_outcomes'
                        AND column_name = 'subject_id') THEN
    ALTER TABLE inbound_outcomes RENAME COLUMN payment_id TO subject_id;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'inbound_outcomes'
                AND column_name = 'refund_id')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns
                      WHERE table_schema = 'public' AND table_name = 'inbound_outcomes'
                        AND column_name = 'completion_id') THEN
    ALTER TABLE inbound_outcomes RENAME COLUMN refund_id TO completion_id;
  END IF;
END $$;

ALTER TABLE inbound_outcomes DROP CONSTRAINT IF EXISTS inbound_outcomes_status_check;
UPDATE inbound_outcomes SET status = 'completed' WHERE status = 'refunded';
ALTER TABLE inbound_outcomes
    ADD CONSTRAINT inbound_outcomes_status_check
    CHECK (status IN ('completed', 'refused', 'error'));
