-- =============================================================================
-- Execution outcome: record the business transaction each in-flight execution
-- belongs to (D45 step 4, docs/product/D45-STEP4-PLAN.md)
-- =============================================================================
--
-- When the outcome reconciler settles a stuck execution, it must attach the
-- resolved evidence to that execution's trust record. The trust record is found
-- by business transaction, so the outcome row has to carry it. Nullable: rows
-- written before this migration have no transaction, and the reconciler reports
-- them for a person to check rather than settling them without evidence.
--
-- Additive and non-destructive. No row is rewritten.

ALTER TABLE execution_outcomes
    ADD COLUMN IF NOT EXISTS business_transaction_id TEXT;
