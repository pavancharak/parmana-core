-- =============================================================================
-- Deny by default: anon, authenticated and PUBLIC get no privileges on public tables
-- =============================================================================
--
-- Supabase's default privileges grant the anon and authenticated roles access to
-- tables created in the public schema. Parmana's tables are read and written by the
-- application over its own database connection, never through the Data API, so no
-- table should be reachable by those roles.
--
-- This migration:
--   1. revokes every privilege on every existing public table from anon,
--      authenticated and PUBLIC;
--   2. changes the default privileges of the role that runs migrations, so a table
--      created later gets no grant to anon or authenticated.
--
-- Any future access for those roles must be an explicit grant in its own migration,
-- and the CI test packages/storage/tests/integration/anon-table-privileges.integration.test.ts
-- fails the build for it. Earlier migrations that granted to anon
-- (20260818150000) are already undone by 20261110130000; this one covers every table.
--
-- Safe to re-run.

DO $$
DECLARE
    t record;
BEGIN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
        EXECUTE format(
            'REVOKE ALL ON TABLE public.%I FROM anon, authenticated, PUBLIC',
            t.tablename
        );
    END LOOP;
END;
$$;

ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
