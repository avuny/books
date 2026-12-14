-- Role and grant verification for the two runtime roles (A7-02). READ ONLY.
--
-- Every statement here is a SELECT: it creates, alters and drops nothing, so it is safe on
-- production and safe to run before the roles exist. Run it as the role that owns the schema and
-- runs migrations (the one in PRODUCTION_DATABASE_URL), on a Neon branch first.
--
-- Each block says what an all-clear looks like. Anything else is the finding. Run blocks 1 and 2
-- before applying either role file, then all of them after every migration batch: a table created
-- by a role whose default privileges were not set is invisible until someone grants by hand.
--
-- Companion files: docs/ops/platform-runbook.md (platform_app, the platform Worker's role) and
-- packages/db/ops/books-app-role.sql (books_app, the Books Worker's read-only-on-catalog role).
-- Neither role is applied by CI or by deploy. Both are owner-run.

-- 1. The roles exist and are ordinary login roles.
SELECT rolname,
       rolcanlogin    AS can_login,
       rolsuper       AS is_superuser,
       rolcreatedb    AS can_create_db,
       rolcreaterole  AS can_create_role,
       rolbypassrls   AS bypasses_rls
FROM pg_roles
WHERE rolname IN ('platform_app', 'books_app')
ORDER BY rolname;
-- All clear: two rows, can_login = true, every other column false.
-- No row for a role means it has not been created yet. Blocks 3 to 9 error on a missing role, so
-- run this one first.

-- 2. Nothing in public is owned by a runtime role.
SELECT c.relname AS object, pg_get_userbyid(c.relowner) AS owner
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
  AND pg_get_userbyid(c.relowner) IN ('platform_app', 'books_app')
ORDER BY 1;
-- All clear: no rows. An owner can alter or drop what it owns, whatever the grants say.

-- 3. platform_app can read and write every public table.
SELECT c.relname AS table_name,
       has_table_privilege('platform_app', c.oid, 'SELECT') AS can_select,
       has_table_privilege('platform_app', c.oid, 'INSERT') AS can_insert,
       has_table_privilege('platform_app', c.oid, 'UPDATE') AS can_update,
       has_table_privilege('platform_app', c.oid, 'DELETE') AS can_delete
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
  AND NOT (has_table_privilege('platform_app', c.oid, 'SELECT')
       AND has_table_privilege('platform_app', c.oid, 'INSERT')
       AND has_table_privilege('platform_app', c.oid, 'UPDATE')
       AND has_table_privilege('platform_app', c.oid, 'DELETE'))
ORDER BY 1;
-- All clear: no rows. A row after a migration batch means a table created by a role whose default
-- privileges were not set: GRANT on it by hand and check block 7.

-- 4. platform_app can use every sequence (inserts into serial or identity columns need this).
SELECT c.relname AS sequence
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'S'
  AND NOT (has_sequence_privilege('platform_app', c.oid, 'USAGE')
       AND has_sequence_privilege('platform_app', c.oid, 'SELECT'))
ORDER BY 1;
-- All clear: no rows.

-- 5. books_app has no write access to plans, catalog and platform configuration.
SELECT c.relname AS table_name,
       has_table_privilege('books_app', c.oid, 'INSERT')   AS can_insert,
       has_table_privilege('books_app', c.oid, 'UPDATE')   AS can_update,
       has_table_privilege('books_app', c.oid, 'DELETE')   AS can_delete,
       has_table_privilege('books_app', c.oid, 'TRUNCATE') AS can_truncate
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
  AND (c.relname IN (
        'plans', 'plan_versions', 'plan_prices', 'plan_entitlements', 'plan_price_provider_refs',
        'addons', 'addon_prices',
        'catalog_modules', 'catalog_features', 'catalog_limits',
        'payment_providers', 'provider_events',
        'platform_settings', 'scheduled_jobs', 'notification_templates', 'notification_log')
    OR c.relname LIKE 'plan\_%'
    OR c.relname LIKE 'catalog\_%'
    OR c.relname LIKE 'platform\_%'
    OR c.relname LIKE 'scheduled\_job%'
    OR c.relname LIKE 'notification\_%'
    OR c.relname LIKE 'provider\_event%')
  AND (has_table_privilege('books_app', c.oid, 'INSERT')
    OR has_table_privilege('books_app', c.oid, 'UPDATE')
    OR has_table_privilege('books_app', c.oid, 'DELETE')
    OR has_table_privilege('books_app', c.oid, 'TRUNCATE'))
ORDER BY 1;
-- All clear: no rows. The name patterns are there so a new catalog or platform table is caught by
-- this check even before someone remembers to add it to the revoke list in books-app-role.sql.

-- 6. books_app has no access at all to the platform admin tables.
SELECT c.relname AS table_name,
       has_table_privilege('books_app', c.oid, 'SELECT')   AS can_select,
       has_table_privilege('books_app', c.oid, 'INSERT')   AS can_insert,
       has_table_privilege('books_app', c.oid, 'UPDATE')   AS can_update,
       has_table_privilege('books_app', c.oid, 'DELETE')   AS can_delete,
       has_table_privilege('books_app', c.oid, 'TRUNCATE') AS can_truncate
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p')
  AND (c.relname IN (
        'platform_admins', 'platform_admin_sessions', 'platform_admin_roles', 'platform_roles',
        'platform_role_permissions', 'platform_invites', 'platform_audit_events',
        'seed_change_requests', 'scheduled_job_runs')
    OR c.relname LIKE 'platform\_admin%'
    OR c.relname LIKE 'platform\_invite%'
    OR c.relname LIKE 'platform\_role%')
  AND (has_table_privilege('books_app', c.oid, 'SELECT')
    OR has_table_privilege('books_app', c.oid, 'INSERT')
    OR has_table_privilege('books_app', c.oid, 'UPDATE')
    OR has_table_privilege('books_app', c.oid, 'DELETE')
    OR has_table_privilege('books_app', c.oid, 'TRUNCATE'))
ORDER BY 1;
-- All clear: no rows.

-- 7. Default privileges are set by the role that runs migrations.
SELECT pg_get_userbyid(d.defaclrole) AS owner_role,
       COALESCE(n.nspname, '<every schema>') AS schema,
       CASE d.defaclobjtype WHEN 'r' THEN 'table' WHEN 'S' THEN 'sequence' ELSE d.defaclobjtype::text END AS object_type,
       d.defaclacl::text AS acl
FROM pg_default_acl d
LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace
ORDER BY 1, 2, 3;
-- All clear: for the migration role (the one in PRODUCTION_DATABASE_URL), one row per object type
-- naming both platform_app and books_app. If the migration role is not in this table, every table a
-- later migration creates is invisible to the Workers until someone grants by hand, which is the
-- failure this check exists for.

-- 8. Neither runtime role can create objects or bypass row-level security.
SELECT r.rolname AS role,
       has_schema_privilege(r.rolname, 'public', 'CREATE') AS can_create_in_public,
       r.rolbypassrls AS bypasses_rls
FROM pg_roles r
WHERE r.rolname IN ('platform_app', 'books_app')
ORDER BY 1;
-- All clear: can_create_in_public and bypasses_rls false for both. USAGE on the schema is what they
-- need; CREATE would let a leaked URL add objects the other Worker can then read.

-- 9. The audit table keeps its own rules. Append-only here is a trigger, not a grant, so this block
-- reads grants and block 10 reads the triggers: a role can hold UPDATE and still be unable to use it.
SELECT r.rolname AS role,
       has_table_privilege(r.rolname, 'public.platform_audit_events', 'SELECT')   AS can_select,
       has_table_privilege(r.rolname, 'public.platform_audit_events', 'INSERT')   AS can_insert,
       has_table_privilege(r.rolname, 'public.platform_audit_events', 'UPDATE')   AS can_update,
       has_table_privilege(r.rolname, 'public.platform_audit_events', 'DELETE')   AS can_delete,
       has_table_privilege(r.rolname, 'public.platform_audit_events', 'TRUNCATE') AS can_truncate
FROM pg_roles r
WHERE r.rolname IN ('platform_app', 'books_app')
ORDER BY 1;
-- All clear: platform_app can select and insert; books_app cannot do any of the five.
-- platform_app holding update, delete or truncate is not a hole on its own, because the triggers in
-- block 10 raise before the statement runs. books_app holding any of them is a finding.

-- 10. The append-only triggers are installed.
SELECT t.tgname AS trigger_name,
       pg_get_triggerdef(t.oid) AS definition,
       t.tgenabled AS enabled   -- 'O' = fires normally
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'platform_audit_events'
  AND NOT t.tgisinternal
ORDER BY 1;
-- All clear: three rows, enabled = 'O':
--   platform_audit_events_append_only_update    BEFORE UPDATE FOR EACH ROW
--   platform_audit_events_append_only_delete    BEFORE DELETE FOR EACH ROW
--   platform_audit_events_append_only_truncate  BEFORE TRUNCATE FOR EACH STATEMENT
-- A missing row is an append-only hole. The truncate trigger is the one that went missing in
-- production once: migration 0036 never applied there, and 0084 restored it. If the truncate row is
-- missing, check which migration the database has actually applied before trusting the ledger.
