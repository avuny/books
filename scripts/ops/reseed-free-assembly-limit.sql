-- Reseed the assembly order monthly limit to 10 for Free organizations whose stored
-- entitlement snapshot still reads 0 (approved by the owner 2026-12-03, WhatsApp 15:16 EET,
-- as a prod write script to run only on his separate go).
--
-- Why: starter plan limits are written into organization_entitlements.resolved at snapshot
-- time and are insert-only. Free orgs snapshotted before PR #552 have no
-- "limit.assembly_orders_per_month" key (a missing finite limit reads as 0), so they cannot
-- create assembly orders even though the Free plan now allows 10/month.
--
-- Scope: orgs on the free path (no live paid subscription) whose stored limit is missing or 0.
-- Orgs without an entitlement row resolve a fresh snapshot on first read and already get 10.
--
-- Idempotent: re-running is a no-op (the WHERE clause no longer matches once the value is 10).
--
-- Usage:
--   Dry run (read-only, default):   psql "$DATABASE_URL" -f reseed-free-assembly-limit.sql
--   Apply (owner-approved only):    psql "$DATABASE_URL" -v apply=1 -f reseed-free-assembly-limit.sql

\set QUIET on
\pset footer off

-- Always show what would change.
select oe.org_id,
       o.name,
       coalesce(oe.resolved->'limits'->>'limit.assembly_orders_per_month', 'MISSING (reads as 0)') as old_value,
       '10'::text as new_value
from organization_entitlements oe
join organizations o on o.id = oe.org_id
where not exists (
        select 1 from subscriptions s
        where s.org_id = oe.org_id and s.status in ('active', 'trialing')
      )
  and coalesce((oe.resolved->'limits'->>'limit.assembly_orders_per_month')::int, 0) = 0
order by o.created_at;

\if :{?apply}
begin;
update organization_entitlements oe
set resolved = jsonb_set(resolved, '{limits,limit.assembly_orders_per_month}', '10'::jsonb, true)
where not exists (
        select 1 from subscriptions s
        where s.org_id = oe.org_id and s.status in ('active', 'trialing')
      )
  and coalesce((oe.resolved->'limits'->>'limit.assembly_orders_per_month')::int, 0) = 0;
commit;
\echo APPLIED
\else
\echo DRY RUN ONLY (pass -v apply=1 to apply, after the owner approves)
\endif
