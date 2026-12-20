-- Generic vocabulary for inbound decisions and outcomes (domain-agnostic
-- release). payment_id becomes subject_id; refund_id becomes completion_id;
-- the outcome status "refunded" becomes "completed". Nothing is deployed yet,
-- so no data is migrated beyond the status rename.

ALTER TABLE inbound_decisions RENAME COLUMN payment_id TO subject_id;

ALTER TABLE inbound_outcomes RENAME COLUMN payment_id TO subject_id;
ALTER TABLE inbound_outcomes RENAME COLUMN refund_id TO completion_id;
ALTER TABLE inbound_outcomes DROP CONSTRAINT IF EXISTS inbound_outcomes_status_check;
UPDATE inbound_outcomes SET status = 'completed' WHERE status = 'refunded';
ALTER TABLE inbound_outcomes
    ADD CONSTRAINT inbound_outcomes_status_check
    CHECK (status IN ('completed', 'refused', 'error'));
