-- Platform (operator) Worker runtime role (A7-02, BKS-05). OWNER-RUN. Not part of the drizzle
-- migrations: nothing applies this file automatically, not CI, not deploy. Read
-- docs/ops/platform-runbook.md first, try it on a Neon branch, then run it as the schema owner role.
--
-- What it does: the platform Worker connects as `platform_app` instead of the owner role. The role
-- gets data access only: SELECT, INSERT, UPDATE and DELETE on the public tables, and USAGE, SELECT
-- on the sequences inserts need. It cannot create, alter or drop anything, cannot create objects in
-- the schema, and cannot truncate. Ownership, migrations and the deploy seed stay with the owner
-- role in PRODUCTION_DATABASE_URL.
--
-- Why data access is broad: the platform Worker reads and writes plans, subscriptions, invoices,
-- payments and the platform admin tables, and reads organizations and users for the back office.
-- The DDL boundary is the part that matters here, and it is enforced below rather than promised.
-- Tightening to a per-table list stays possible; packages/db/ops/role-verify.sql blocks 3, 4 and 10
-- check the result of this file.
--
-- No secret value belongs in this file, and there is no password placeholder to forget: the file
-- refuses to provision unless a real secret is supplied at run time (#2217 review, agent-002).
--
--   psql "$PRODUCTION_DATABASE_URL" -v platform_app_password="<generated secret>" \
--     -f packages/db/ops/platform-app-role.sql
--
-- The check runs before any role change and fails closed on a missing value, a value shorter than
-- 24 characters, or a value that reads like a placeholder. A run that skips it creates no role.
-- Generate the secret as hex or base64 without a single quote in it; the value is substituted into
-- the statements below, so a quote would break the statement rather than the guard.

\set ON_ERROR_STOP on

\if :{?platform_app_password}
\else
\warn 'platform_app_password is not set: re-run with -v platform_app_password=<generated secret>. Nothing was changed.'
-- A failing statement rather than \quit, so a missing password exits non-zero: a script that
-- "succeeds" without provisioning is exactly the silent no-op this guard exists to prevent.
SELECT CAST('platform_app_password is not set; nothing was changed' AS integer);
\endif

-- Refuses a placeholder or a short value before the transaction opens. The cast is deliberate: it
-- raises with the message below as the error text, and \set ON_ERROR_STOP stops the file there.
SELECT CASE
  WHEN length(:'platform_app_password') >= 24
   AND :'platform_app_password' !~* '^(<generated>|changeme|change-me|placeholder|password|passw0rd|secret|example|test|todo|xxx)'
  THEN 1
  ELSE CAST('platform_app_password must be a generated secret of at least 24 characters, not a placeholder; nothing was changed' AS integer)
END AS platform_app_password_ok;

BEGIN;

-- 1. Role. LOGIN only: no role membership, no CREATEDB, no CREATEROLE, no superuser, and
--    NOINHERIT so it cannot pick up grants from a role it is added to later.
CREATE ROLE platform_app LOGIN NOINHERIT PASSWORD :'platform_app_password';

-- 2. Schema usage without the right to create objects in it. USAGE lets it resolve names; CREATE
--    would let it add tables, views or functions, which is DDL and belongs to the owner role.
GRANT USAGE ON SCHEMA public TO platform_app;
REVOKE CREATE ON SCHEMA public FROM platform_app;

-- 3. Data access, and nothing beyond it: no TRUNCATE, no REFERENCES, no TRIGGER.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO platform_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO platform_app;

-- 3b. The audit table is append-only (PA-R6). Its triggers already refuse UPDATE, DELETE and
--     TRUNCATE, so removing the privileges changes no behaviour today; it means a future code path
--     that tries gets a permission error instead of relying on a trigger to catch it.
REVOKE UPDATE, DELETE, TRUNCATE ON platform_audit_events FROM platform_app;

-- 4. Tables and sequences added by later migrations (run by the owner role) get the same data
--    access, so a new table does not break the back office after a migration batch. This grants
--    data access only; the schema-level REVOKE in step 2 is what keeps DDL out.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO platform_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO platform_app;

COMMIT;

-- Verify (each line must return the value in the comment). The first one is the guard's own
-- evidence: a role whose password is still the documented placeholder cannot come out of this file.
-- SELECT rolcanlogin, rolpassword IS NOT NULL AS has_password
--   FROM pg_authid WHERE rolname = 'platform_app';                                       -- t, t
-- SELECT has_table_privilege('platform_app', 'public.payment_providers', 'INSERT');       -- t
-- SELECT has_table_privilege('platform_app', 'public.platform_audit_events', 'INSERT');   -- t
-- SELECT has_table_privilege('platform_app', 'public.platform_audit_events', 'UPDATE');   -- f
-- SELECT has_table_privilege('platform_app', 'public.plans', 'TRUNCATE');                 -- f
-- SELECT has_schema_privilege('platform_app', 'public', 'CREATE');                        -- f
-- SELECT has_schema_privilege('platform_app', 'public', 'USAGE');                         -- t
-- SELECT rolcreatedb, rolcreaterole, rolsuper, rolinherit
--   FROM pg_roles WHERE rolname = 'platform_app';                                          -- f, f, f, f

-- Rollback (point the platform Worker back at the owner URL first):
-- DROP OWNED BY platform_app;
-- DROP ROLE platform_app;
