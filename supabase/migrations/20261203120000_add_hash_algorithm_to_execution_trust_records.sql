-- =============================================================================
-- Persist the hash algorithm on execution_trust_records (decision D28)
--
-- hash_algorithm: ExecutionTrustRecord.hashAlgorithm, the hash that produced
-- trust_record_hash. A schema version 3 record is refused by every verifier
-- unless it names the hash. Without this column the value was dropped on
-- save, so a record reloaded from Postgres failed verification.
--
-- Nullable: absent means a record written before D28, which carries no name.
-- =============================================================================

ALTER TABLE execution_trust_records
ADD COLUMN IF NOT EXISTS hash_algorithm TEXT;
