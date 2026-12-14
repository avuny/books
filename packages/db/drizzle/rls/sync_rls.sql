-- OPT-IN ONLY. NOT applied by any migration, NOT in the journal,
-- and NOT protection for sync today. Do not cite this file as
-- tenant isolation until it is applied AND verified (see below).
--
-- Why it is not enabled (verified 2026-11-30):
-- 1. Tenant isolation in this repo is service-level `org_id`
--    scoping: every sync query filters org_id (see
--    sync.isolation.spec.ts). No ROW LEVEL SECURITY / CREATE POLICY
--    exists in any migration.
-- 2. These policies gate on `current_setting('app.org_id')`. The
--    server would have to SET that value on every connection /
--    transaction before any sync query runs. Production uses
--    drizzle-orm/neon-http, which is stateless per query — a SET
--    issued on one HTTP request does not carry to the next query —
--    so the setting cannot be carried reliably on the current
--    driver. Enabling RLS without that plumbing would fail closed
--    (every sync query returns nothing, including the server's own)
--    or, if the setting were ever left unset, fail open for the
--    wrong reason. The WebSocket transaction pool path
--    (createDbClient) could carry it, but that is not wired for
--    request-scoped settings today.
-- 3. RLS is a second layer, not a replacement: the service-level
--    scoping stays regardless. If RLS is ever enabled, the
--    isolation spec must be extended with a live-DB test that sets
--    app.org_id to tenant B and proves tenant A's rows are
--    invisible at the SQL level.
--
-- To apply (operator step, after the app sets app.org_id per
-- request): psql -f packages/db/drizzle/rls/sync_rls.sql
-- To verify: SET app.org_id = '<tenant-b-uuid>'; SELECT count(*)
-- FROM sync_captures; -- must be 0 for tenant A's rows.
-- To roll back: ALTER TABLE ... DISABLE ROW LEVEL SECURITY (per table).

ALTER TABLE "sync_change_log" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sync_change_log_tenant" ON "sync_change_log"
  USING ("org_id" = current_setting('app.org_id', true)::uuid)
  WITH CHECK ("org_id" = current_setting('app.org_id', true)::uuid);

ALTER TABLE "sync_applied_mutations" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sync_applied_mutations_tenant" ON "sync_applied_mutations"
  USING ("org_id" = current_setting('app.org_id', true)::uuid)
  WITH CHECK ("org_id" = current_setting('app.org_id', true)::uuid);

ALTER TABLE "sync_state" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sync_state_tenant" ON "sync_state"
  USING ("org_id" = current_setting('app.org_id', true)::uuid)
  WITH CHECK ("org_id" = current_setting('app.org_id', true)::uuid);

ALTER TABLE "sync_tombstones" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sync_tombstones_tenant" ON "sync_tombstones"
  USING ("org_id" = current_setting('app.org_id', true)::uuid)
  WITH CHECK ("org_id" = current_setting('app.org_id', true)::uuid);

ALTER TABLE "sync_captures" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sync_captures_tenant" ON "sync_captures"
  USING ("org_id" = current_setting('app.org_id', true)::uuid)
  WITH CHECK ("org_id" = current_setting('app.org_id', true)::uuid);

ALTER TABLE "sync_attachments" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sync_attachments_tenant" ON "sync_attachments"
  USING ("org_id" = current_setting('app.org_id', true)::uuid)
  WITH CHECK ("org_id" = current_setting('app.org_id', true)::uuid);

ALTER TABLE "sync_audit_chain" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sync_audit_chain_tenant" ON "sync_audit_chain"
  USING ("org_id" = current_setting('app.org_id', true)::uuid)
  WITH CHECK ("org_id" = current_setting('app.org_id', true)::uuid);

ALTER TABLE "sync_reconciliation_runs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sync_reconciliation_runs_tenant" ON "sync_reconciliation_runs"
  USING ("org_id" = current_setting('app.org_id', true)::uuid)
  WITH CHECK ("org_id" = current_setting('app.org_id', true)::uuid);
