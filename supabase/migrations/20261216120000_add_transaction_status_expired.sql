-- Declarations that are never released (EXPIRED status).
--
-- A declared transaction that is not released within its window is moved to
-- EXPIRED by the declaration expiry sweep, or at the moment a release is
-- refused for age. EXPIRED is terminal. The stage "expire" is the stage that
-- writes it. Status events are unsigned operational state (ADR-0012), so no
-- signed record changes.
--
-- The CHECK constraints from 20261115140000 list the values and stages allowed
-- then. They are replaced here, not extended by a separate table.

ALTER TABLE transaction_status_events
    DROP CONSTRAINT IF EXISTS transaction_status_events_status_check;

ALTER TABLE transaction_status_events
    ADD CONSTRAINT transaction_status_events_status_check CHECK (status IN (
        'RECEIVED',
        'POLICY_EVALUATED',
        'APPROVED',
        'REJECTED',
        'EXECUTING',
        'EXECUTED',
        'FAILED',
        'VERIFIED',
        'EXPIRED'
    ));

ALTER TABLE transaction_status_events
    DROP CONSTRAINT IF EXISTS transaction_status_events_stage_check;

ALTER TABLE transaction_status_events
    ADD CONSTRAINT transaction_status_events_stage_check CHECK (stage IN (
        'declare',
        'decide',
        'sign',
        'execute',
        'verify',
        'reconcile',
        'expire'
    ));

-- The expiry sweep looks for RECEIVED events by age.
CREATE INDEX IF NOT EXISTS idx_transaction_status_events_received_at
    ON transaction_status_events (occurred_at)
    WHERE status = 'RECEIVED';
