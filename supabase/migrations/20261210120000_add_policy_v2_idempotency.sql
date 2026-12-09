-- Policy version 2: idempotency keys for decisions.
--
-- A caller that retries a decision (after a timeout, say) sends the same Idempotency-Key. The first
-- decision under a key records one row here, in the same transaction as its evidence record, so a
-- retry returns the stored response instead of recording a second decision. The primary key is
-- scoped to the caller, so one caller's key cannot collide with another's. Two concurrent requests
-- with the same key cannot both commit: the second loses on the primary key, and its commit is
-- retried, which then finds the stored response.
--
-- request_hash is the hash of the request the key was first used with. A later request with the
-- same key and a different hash is refused, not replayed.

CREATE TABLE IF NOT EXISTS policy_v2_idempotency (
  caller_id text NOT NULL,
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (caller_id, idempotency_key)
);

ALTER TABLE policy_v2_idempotency ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON policy_v2_idempotency FROM anon, authenticated;
