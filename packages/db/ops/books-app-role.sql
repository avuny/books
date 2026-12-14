-- Books Worker runtime role (A7-02, PAC13). OWNER-RUN. Not part of the drizzle migrations: nothing
-- applies this file automatically, not CI, not deploy. Read docs/ops/platform-runbook.md first,
-- try it on a Neon branch, then run it as the schema owner role.
--
-- What it does: the Books Worker connects as `books_app` instead of the owner role. books_app can
-- read and write tenant data, can only READ plans and catalog tables, and cannot touch the platform
-- admin tables at all. Migrations and the deploy-time seed keep using the owner role
-- (PRODUCTION_DATABASE_URL), which is where plans and catalog rows are written.
--
-- Checked against the code on dev (Dec 2026): the Books runtime writes subscriptions, invoices,
-- payments, invoice lines and counters (plan and billing page), organization entitlements and
-- modules (recompute), and nothing in the "read only" or "no access" lists below.

BEGIN;

-- 1. Role. Set the password in your password manager; replace the placeholder.
CREATE ROLE books_app LOGIN PASSWORD '<generated>';
GRANT USAGE ON SCHEMA public TO books_app;

-- 2. Start from full tenant access ...
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO books_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO books_app;

-- 3. ... then take back write access on plan and catalog tables (read only).
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON
  plans, plan_versions, plan_prices, plan_entitlements, plan_price_provider_refs,
  addons, addon_prices,
  catalog_modules, catalog_features, catalog_limits,
  payment_providers, provider_events,
  platform_settings, scheduled_jobs, notification_templates, notification_log
FROM books_app;

-- 4. ... and remove the platform admin tables completely.
REVOKE ALL ON
  platform_admins, platform_admin_sessions, platform_admin_roles, platform_roles,
  platform_role_permissions, platform_invites, platform_audit_events,
  seed_change_requests, scheduled_job_runs
FROM books_app;

-- 5. Tables added by later migrations (run by the owner role) get tenant access by default so a new
--    tenant table does not break Books. A new platform or catalog table must be added to steps 3 or
--    4 by hand, in the same change that adds the table.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO books_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO books_app;

COMMIT;

-- Verify (each line must return the value in the comment):
-- SELECT has_table_privilege('books_app', 'public.plans', 'SELECT');              -- t
-- SELECT has_table_privilege('books_app', 'public.plans', 'UPDATE');              -- f
-- SELECT has_table_privilege('books_app', 'public.catalog_modules', 'INSERT');    -- f
-- SELECT has_table_privilege('books_app', 'public.platform_admins', 'SELECT');    -- f
-- SELECT has_table_privilege('books_app', 'public.platform_audit_events', 'SELECT'); -- f
-- SELECT has_table_privilege('books_app', 'public.invoices', 'INSERT');           -- t
-- SELECT has_table_privilege('books_app', 'public.organization_entitlements', 'UPDATE'); -- t

-- Rollback (point the Books Worker back at the owner URL first):
-- DROP OWNED BY books_app;
-- DROP ROLE books_app;
