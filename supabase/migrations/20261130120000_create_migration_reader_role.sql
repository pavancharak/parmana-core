-- =============================================================================
-- Read-only role for the migration drift check
-- =============================================================================
--
-- The daily drift check (.github/workflows/migration-drift.yml) and the credentials check
-- read production's migration history, through the connection in the repository secret
-- SUPABASE_DB_URL_READONLY. This migration creates the role that connection uses, so the
-- role and its grants are in version control, not in a manual SQL step.
--
-- What this migration does:
--   1. creates parmana_migration_reader as a NOLOGIN role, so it cannot connect yet;
--   2. grants it USAGE on the migration history schema and SELECT on the history table,
--      and nothing else.
--
-- What it does NOT do: give the role a login or a password. A password is never written in
-- a migration. The owner sets it once, outside the repository, with:
--
--     ALTER ROLE parmana_migration_reader WITH LOGIN PASSWORD '<from the secret manager>';
--
-- Until that step is done, the role cannot connect, and the drift check fails as it does now.
--
-- The grants apply only where the history schema exists. The Supabase CLI creates it when
-- migrations run through it, so a database built from the bundle alone may not have it yet.
--
-- Safe to re-run.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'parmana_migration_reader') THEN
        CREATE ROLE parmana_migration_reader NOLOGIN;
    END IF;
END;
$$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'supabase_migrations')
       AND EXISTS (SELECT 1 FROM pg_class c
                    JOIN pg_namespace n ON n.oid = c.relnamespace
                   WHERE n.nspname = 'supabase_migrations' AND c.relname = 'schema_migrations') THEN
        GRANT USAGE ON SCHEMA supabase_migrations TO parmana_migration_reader;
        GRANT SELECT ON supabase_migrations.schema_migrations TO parmana_migration_reader;
    END IF;
END;
$$;
