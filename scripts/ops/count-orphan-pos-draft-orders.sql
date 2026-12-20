-- Count the sales orders a denied quick sale can leave behind (#1858).
--
-- Read-only. No write, no schema change, no transaction that could hold a lock beyond the statement.
-- Run it with a read-only role or default_transaction_read_only=on.
--
-- Why this exists: a POS quick sale posts its sales order first and confirms it second. When the
-- confirm is refused for a missing permission, the engine's cleanup deletes the draft - and that
-- delete needs the cashier's own delete grant, which the same role usually lacks. The result is a
-- DRAFT sales order with no pos_sales row pointing at it, invisible in the product: nothing lists
-- sales orders by "has no sale behind it", so nobody sees the residue accumulate.
--
-- #1855 (the refusal naming the missing permission) tells an admin what to grant. It does not answer
-- whether compensation should depend on grants a cashier role does not hold. This count is the number
-- that decision needs, and it is safe to produce before the decision is made.
--
-- What it does NOT claim: a DRAFT order with no pos_sales row is not proof of a failed quick sale. A
-- draft a human abandoned on purpose looks identical here. The per-org split and the age bands are
-- what separate the two by eye.
--
-- Usage:
--   psql "$DATABASE_URL" -f count-orphan-pos-draft-orders.sql

\set QUIET on
\pset footer off

-- 1. The headline number: DRAFT sales orders no pos_sales row references.
select count(*) as orphan_draft_orders
from sales_orders so
where so.status = 'DRAFT'
  and not exists (
    select 1 from pos_sales ps where ps.sales_order_id = so.id
  );

-- 2. Per organisation, newest first, so a single cashier's failures stand out from a whole tenant
--    that works in drafts.
select so.org_id,
       o.name as org_name,
       count(*) as orphan_drafts,
       min(so.created_at) as oldest,
       max(so.created_at) as newest
from sales_orders so
join organizations o on o.id = so.org_id
where so.status = 'DRAFT'
  and not exists (
    select 1 from pos_sales ps where ps.sales_order_id = so.id
  )
group by so.org_id, o.name
order by count(*) desc, max(so.created_at) desc;

-- 3. Age bands. A cluster of drafts created minutes apart with nothing since is the signature the
--    quick-sale residue leaves; drafts spread over weeks are more likely abandoned by hand.
select case
         when so.created_at > now() - interval '1 day'  then 'last 24h'
         when so.created_at > now() - interval '7 days' then 'last 7 days'
         when so.created_at > now() - interval '30 days' then 'last 30 days'
         else 'older than 30 days'
       end as age_band,
       count(*) as orphan_drafts
from sales_orders so
where so.status = 'DRAFT'
  and not exists (
    select 1 from pos_sales ps where ps.sales_order_id = so.id
  )
group by 1
order by min(so.created_at) desc;

-- 4. The detail, capped so the output stays readable on a tenant with a lot of drafts.
select so.id,
       so.org_id,
       so.number,
       so.created_at,
       so.created_by,
       so.party_id
from sales_orders so
where so.status = 'DRAFT'
  and not exists (
    select 1 from pos_sales ps where ps.sales_order_id = so.id
  )
order by so.created_at desc
limit 100;
