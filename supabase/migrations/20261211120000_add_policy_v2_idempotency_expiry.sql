-- Policy version 2: idempotency keys expire.
--
-- A key holds its stored response for a retention window (IDEMPOTENCY_RETENTION_MS in
-- packages/policy/src/v2/persistence.ts, 24 hours). After it, the key is free and the same key is a
-- new decision. Each write removes the expired rows, so the table holds only keys still in force.
--
-- Rows written before this migration are given the window from their creation time.

ALTER TABLE policy_v2_idempotency
  ADD COLUMN IF NOT EXISTS stored_at timestamptz,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

UPDATE policy_v2_idempotency
   SET stored_at = created_at,
       expires_at = created_at + interval '24 hours'
 WHERE stored_at IS NULL OR expires_at IS NULL;

ALTER TABLE policy_v2_idempotency
  ALTER COLUMN stored_at SET NOT NULL,
  ALTER COLUMN expires_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS policy_v2_idempotency_expires_at
  ON policy_v2_idempotency (expires_at);
