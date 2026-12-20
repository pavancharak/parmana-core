-- =============================================================================
-- Policy change approval records carry the checker's step-up authorization (D40).
--
-- step_up_authorization_json holds the version 1 or version 2 step-up
-- authorization that PolicyChangeApprovalService verified when the change
-- was approved. It is part of the record's signed bytes, so the record shows
-- which checker key authorized the approval. NULL on records written before
-- D40, which are not re-signed.
-- =============================================================================

ALTER TABLE policy_change_approval_records
ADD COLUMN IF NOT EXISTS step_up_authorization_json JSONB;
