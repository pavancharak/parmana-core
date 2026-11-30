-- =============================================================================
-- Policy Change Approval Record: approver key binding
--
-- Adds approver_key_id: the keyId of the step-up key the checker signed the
-- approval with. The approve route verifies that signature before the record
-- is created, and PolicyChangeApprovalService embeds the keyId in the record's
-- signed payload (PolicyChangeCrypto.canonicalRecord).
--
-- Nullable: records written before this migration have no key ID and are not
-- re-signed. Their signatures remain valid over their original payload.
-- =============================================================================

ALTER TABLE policy_change_approval_records
ADD COLUMN IF NOT EXISTS approver_key_id TEXT;
