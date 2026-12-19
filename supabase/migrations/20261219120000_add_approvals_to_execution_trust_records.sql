-- =============================================================================
-- Persist the signed approvals a trust record relied on (decision D39)
--
-- approvals_json: ExecutionTrustRecord.approvals, the signed Approval
-- Artifacts the approval signals verified before the authorization was
-- issued. Nullable: absent for a record with no approval, and for any record
-- built before this column existed. The whole-record signature covers it.
-- =============================================================================

ALTER TABLE execution_trust_records
ADD COLUMN IF NOT EXISTS approvals_json JSONB;
