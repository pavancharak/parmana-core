-- HANDBOOK-D1 (docs/internal/DECISION-REGISTER.md). The handbook download no longer asks for an
-- email address, so the email addresses captured before that change are deleted.
--
-- DESTRUCTIVE. This migration must not be applied until the owner has approved it in writing
-- (operator runbook PRODUCTION-MIGRATIONS (private repository), sections 8 and 9), a verified backup
-- exists, and the row count has been recorded in the decision register.
--
-- The table itself is kept. Dropping it is a separate decision.

DELETE FROM handbook_download_leads;
