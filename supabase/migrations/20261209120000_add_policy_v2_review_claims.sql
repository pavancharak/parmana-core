-- Policy version 2: one open review item per held action (identity key).
--
-- policy_v2_review_claims holds one row for each review item that is open or assigned and carries
-- an identity. The unique index on identity means two open items for the same held action cannot
-- both be written, whichever writer gets there first. The rows are kept in step with the review
-- snapshot by the writer, in the same transaction (see packages/policy/src/v2/persistence.ts), so
-- a row is removed as soon as its item is decided, refused or expired.
--
-- Items opened before identities existed have no row, so they are not claimed.

CREATE TABLE IF NOT EXISTS policy_v2_review_claims (
  item_id text PRIMARY KEY,
  identity text NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS policy_v2_review_claims_one_open_per_identity
  ON policy_v2_review_claims (identity);

ALTER TABLE policy_v2_review_claims ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON policy_v2_review_claims FROM anon, authenticated;
