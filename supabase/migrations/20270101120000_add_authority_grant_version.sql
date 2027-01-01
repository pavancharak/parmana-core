-- =============================================================================
-- Authority grant version (D46, step 1)
--
-- Each grant carries a version, starting at 1. Existing grants become
-- version 1. A later step increments the version on each approved change
-- and records it on the authorization. This migration only adds the column
-- and reads it; it does not change how any grant is made or revoked.
-- =============================================================================

ALTER TABLE authority_grants
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1
    CHECK (version >= 1);
