-- Count the organizations at risk from #1736: no live subscription, yet the stored
-- entitlement snapshot may still grant modules through the defaultForNewOrgs fallback
-- in packages/entitlements/src/recompute.ts.
--
-- Read-only. Run against production by the monitoring seat / owner only; this lane has
-- no production access. The count decides the flip shape: zero means the fail-closed
-- recompute change plus tests, non-zero means the same change plus a backfill that
-- attaches the default plan to exactly the organizations listed by query 3.
--
-- Live statuses mirror SUBSCRIPTION_LIVE_STATUSES in
-- packages/contracts/src/entitlement/constants.ts. If that list changes, change it here.
--
-- Usage: psql "$DATABASE_URL" -f count-no-subscription-orgs.sql

\set QUIET on
\pset footer off

-- 1. Configuration facts: is the fallback granting today, and does creation attach a plan?
select 'plan flagged defaultForNewOrgs' as fact,
       coalesce(string_agg(code, ', ' order by code), '(none)') as value
from plans
where metadata ->> 'defaultForNewOrgs' = 'true'
union all
select 'org.defaults row',
       coalesce(
         (select value::text from platform_settings where key = 'org.defaults'),
         '(absent)'
       );

-- 2. The at-risk set, split by how the organization got there and what it holds today.
--    "Enabled switchable modules" excludes core, which stays on for every organization.
with org_state as (
  select o.id,
         o.code,
         o.created_at,
         exists (select 1 from subscriptions s where s.org_id = o.id) as has_any_subscription,
         exists (
           select 1 from subscriptions s
           where s.org_id = o.id
             and s.status in ('created', 'trialing', 'active', 'past_due', 'canceling')
         ) as has_live_subscription
  from organizations o
  where o.deleted_at is null
),
at_risk as (
  select os.*,
         oe.access_state,
         coalesce(
           (
             select count(*)
             from jsonb_each(oe.resolved -> 'modules') as m (module_key, module_state)
             where m.module_key <> 'core'
               and m.module_state ->> 'state' = 'enabled'
           ),
           0
         ) as enabled_switchable_modules
  from org_state os
  left join organization_entitlements oe on oe.org_id = os.id
  where not os.has_live_subscription
)
select case
         when not has_any_subscription then 'no subscription row at all'
         else 'subscription rows, none live'
       end as set_name,
       coalesce(access_state::text, '(no snapshot)') as access_state,
       count(*) as organizations,
       count(*) filter (where enabled_switchable_modules > 0) as with_enabled_modules,
       coalesce(max(enabled_switchable_modules), 0) as max_enabled_modules
from at_risk
group by set_name, access_state
order by set_name, access_state;

-- 3. The exact organizations a backfill would touch, oldest first. Empty means no backfill.
select o.id as org_id,
       o.code,
       o.created_at,
       exists (select 1 from subscriptions s where s.org_id = o.id) as has_any_subscription,
       oe.access_state,
       oe.version as snapshot_version,
       (
         select string_agg(m.module_key, ', ' order by m.module_key)
         from jsonb_each(oe.resolved -> 'modules') as m (module_key, module_state)
         where m.module_key <> 'core'
           and m.module_state ->> 'state' = 'enabled'
       ) as enabled_modules
from organizations o
left join organization_entitlements oe on oe.org_id = o.id
where o.deleted_at is null
  and not exists (
    select 1 from subscriptions s
    where s.org_id = o.id
      and s.status in ('created', 'trialing', 'active', 'past_due', 'canceling')
  )
order by o.created_at, o.code;
