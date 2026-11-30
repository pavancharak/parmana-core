-- =============================================================================
-- RFC-0032 phase 2: a non-owner application role, and a migration owner role
-- =============================================================================
--
-- Phase 2 of docs/internal/rfcs/RFC-0032-Tenant-Isolation.md. It creates the roles and
-- their grants, and nothing else. No behaviour changes: the application still connects as it
-- does today. Switching the connection to parmana_app is a later step, after forced row-level
-- security (phase 5).
--
-- What this migration does:
--   1. creates parmana_app: the role the application will connect as. NOLOGIN, NOBYPASSRLS,
--      not a superuser. It can read and write only the tables the code queries, and only with
--      the statements the code uses (an audit of every query, RFC-0032 section 2A).
--   2. creates parmana_migration_owner: the role that will own the schema when migrations run
--      under a non-owner account. NOLOGIN, NOBYPASSRLS. It owns nothing yet. Transferring
--      ownership is a separate, reviewed step.
--   3. grants parmana_app USAGE on the public schema, and the table privileges below.
--   4. grants parmana_app USAGE on each sequence owned by a table it can write to.
--
-- What it does NOT do: give either role a login or a password (the owner does that outside
-- the repository), change any table's owner, or enable or force row-level security.
--
-- Not granted, on purpose:
--   - handbook_download_leads: D8 (retention period) is not decided. It gets a grant when D8 is.
--   - kill_switch_state, kill_switch_probe: no query in the code. They get a grant only if code
--     starts to use them.
--   Any table created later gets no grant until a migration grants it. Default privileges are
--   not used, so the default is no access.
--
-- Checked on a scratch Postgres 16 with the bundle applied. parmana_app can read the granted
-- tables, can delete only where the code deletes, and cannot update or delete the append-only
-- policy_v2 audit tables. Row-level security is already enabled on these tables, and parmana_app
-- has no policy on them, so writes as parmana_app are refused (for example to consumed_nonces).
-- That is why the connection is not switched to parmana_app in this phase: the policies come in
-- phase 5.

-- Safe to re-run: CREATE ROLE is guarded, and GRANT is idempotent.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'parmana_app') THEN
        CREATE ROLE parmana_app NOLOGIN NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'parmana_migration_owner') THEN
        CREATE ROLE parmana_migration_owner NOLOGIN NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
    END IF;
END;
$$;

GRANT USAGE ON SCHEMA public TO parmana_app;

GRANT SELECT, INSERT, UPDATE ON public.approval_issuer_changes TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.approval_issuers TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.authority_grant_changes TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.authority_grants TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.business_signal_source_changes TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.business_signal_sources TO parmana_app;
GRANT SELECT, INSERT ON public.business_transactions TO parmana_app;
GRANT SELECT, INSERT ON public.caller_audit_events TO parmana_app;
GRANT SELECT, INSERT ON public.caller_key_revocations TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.challenge_records TO parmana_app;
GRANT SELECT, INSERT, DELETE ON public.consumed_approval_nonces TO parmana_app;
GRANT INSERT ON public.consumed_nonces TO parmana_app;
GRANT INSERT ON public.consumed_policy_change_step_up_nonces TO parmana_app;
GRANT SELECT, INSERT ON public.execution_audit_events TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.execution_intents TO parmana_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.execution_outcomes TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.execution_trust_records TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.executions TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.external_connector_changes TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.external_connectors TO parmana_app;
GRANT SELECT, INSERT ON public.inbound_decisions TO parmana_app;
GRANT SELECT, INSERT ON public.inbound_outcomes TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.pending_policy_changes TO parmana_app;
GRANT SELECT, INSERT ON public.policies TO parmana_app;
GRANT SELECT, INSERT ON public.policy_change_approval_records TO parmana_app;
GRANT SELECT, INSERT ON public.policy_v2_audit TO parmana_app;
GRANT SELECT, INSERT ON public.policy_v2_delivery_events TO parmana_app;
GRANT SELECT, INSERT ON public.policy_v2_evidence TO parmana_app;
GRANT SELECT, INSERT, DELETE ON public.policy_v2_nonces TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.policy_v2_state TO parmana_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rate_limit_counters TO parmana_app;
GRANT SELECT, INSERT ON public.receipts TO parmana_app;
GRANT SELECT, INSERT, UPDATE ON public.refusal_record_outbox TO parmana_app;
GRANT SELECT, INSERT ON public.refusal_records TO parmana_app;
GRANT SELECT, INSERT ON public.transaction_status_events TO parmana_app;
GRANT SELECT, INSERT ON public.verifications TO parmana_app;

-- Sequences owned by a granted table (identity columns and serial columns), and the named
-- sequence the policy approval ordering reads with nextval().
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT DISTINCT seq.relname AS seq_name
          FROM pg_depend d
          JOIN pg_class seq ON seq.oid = d.objid AND seq.relkind = 'S'
          JOIN pg_class tbl ON tbl.oid = d.refobjid AND tbl.relkind = 'r'
          JOIN pg_namespace n ON n.oid = tbl.relnamespace
         WHERE n.nspname = 'public'
           AND tbl.relname IN ('approval_issuer_changes', 'approval_issuers', 'authority_grant_changes',
               'authority_grants', 'business_signal_source_changes', 'business_signal_sources',
               'business_transactions', 'caller_audit_events', 'caller_key_revocations',
               'challenge_records', 'consumed_approval_nonces', 'consumed_nonces',
               'consumed_policy_change_step_up_nonces', 'execution_audit_events', 'execution_intents',
               'execution_outcomes', 'execution_trust_records', 'executions', 'external_connector_changes',
               'external_connectors', 'inbound_decisions', 'inbound_outcomes', 'pending_policy_changes',
               'policies', 'policy_change_approval_records', 'policy_v2_audit', 'policy_v2_delivery_events',
               'policy_v2_evidence', 'policy_v2_nonces', 'policy_v2_state', 'receipts',
               'refusal_record_outbox', 'refusal_records', 'transaction_status_events', 'verifications',
               'rate_limit_counters')
        UNION
        SELECT 'policy_change_approval_records_approval_sequence_seq'
    LOOP
        IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                    WHERE n.nspname = 'public' AND c.relname = r.seq_name AND c.relkind = 'S') THEN
            EXECUTE format('GRANT USAGE ON SEQUENCE public.%I TO parmana_app', r.seq_name);
        END IF;
    END LOOP;
END;
$$;
