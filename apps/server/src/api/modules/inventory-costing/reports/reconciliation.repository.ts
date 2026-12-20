import { sql, type SQL } from "drizzle-orm"
import type { DB } from "@avuny/db"
import { RECONCILIATION_OFFENDER_LIMIT } from "@avuny/contracts"

/** `db.execute` returns `{ rows }` on the pg drivers and the bare array on others. */
export const rowsOf = <T>(res: unknown): T[] =>
  (Array.isArray(res) ? res : ((res as { rows?: T[] }).rows ?? [])) as T[]

export type InvariantRows = {
  count: number
  skipped: number
  offenders: { ref: string; detail: Record<string, string | null> }[]
}

/**
 * One grouped invariant query's outcome for the scheduled check (#1640). A rejected query is
 * reported, not thrown, so the caller can state a partial or failed run instead of losing the
 * whole pass to the first failure.
 */
export type GroupedInvariantResult =
  | { status: "fulfilled"; orgIds: string[] }
  | { status: "rejected"; reason: string }

type Raw = { ref: string; detail: Record<string, string | null>; total: string }

/**
 * Read only SQL for the reconciliation invariants (inventory-costing SPEC section 10). Every query is
 * scoped to one organization and returns the full offender count plus the first rows. Nothing here
 * writes. Quantities are numeric(18,6) and values are bigint minor units, compared exactly in SQL.
 */
export function createReconciliationRepository({ db }: { db: DB }) {
  const run = async (query: SQL, skipped = 0): Promise<InvariantRows> => {
    const rows = rowsOf<Raw>(await db.execute(query))
    return {
      count: rows.length === 0 ? 0 : Number(rows[0]!.total),
      skipped,
      offenders: rows.map((r) => ({ ref: r.ref, detail: r.detail })),
    }
  }
  const LIMIT = sql.raw(String(RECONCILIATION_OFFENDER_LIMIT))

  return {
    /**
     * I1. Weighted average: pool quantity equals the stock on hand of the item (a pool or stock without the
     * other side counts as zero). FIFO: the remaining quantity of the layers equals on hand per inventory item.
     */
    async i1(orgId: string): Promise<InvariantRows> {
      return run(sql`
        with stock as (
          select item_id, sum(on_hand_qty) as qty from inventory_items where org_id = ${orgId} group by item_id
        ), wac as (
          select i.id::text as ref,
                 jsonb_build_object('kind', 'weighted_average', 'poolQty', coalesce(p.on_hand_qty, 0)::text,
                                    'stockQty', coalesce(s.qty, 0)::text) as detail
          from items i
          left join inventory_cost_pools p on p.org_id = i.org_id and p.item_id = i.id and p.scope_warehouse_id is null
          left join stock s on s.item_id = i.id
          where i.org_id = ${orgId}
            and (i.inventory_valuation_method = 'weighted_average' or p.id is not null)
            and coalesce(p.on_hand_qty, 0) <> coalesce(s.qty, 0)
        ), fifo as (
          select ii.id::text as ref,
                 jsonb_build_object('kind', 'fifo', 'itemId', ii.item_id::text, 'layerQty', coalesce(l.qty, 0)::text,
                                    'stockQty', ii.on_hand_qty::text) as detail
          from inventory_items ii
          join items i on i.org_id = ii.org_id and i.id = ii.item_id
          left join (
            select inventory_item_id, sum(remaining_qty) as qty from inventory_cost_layers where org_id = ${orgId} group by inventory_item_id
          ) l on l.inventory_item_id = ii.id
          where ii.org_id = ${orgId} and i.inventory_valuation_method = 'fifo'
            and coalesce(l.qty, 0) <> ii.on_hand_qty
        ), bad as (select * from wac union all select * from fifo)
        select ref, detail, count(*) over ()::text as total from bad order by ref limit ${LIMIT}`)
    },

    /** I2. Pool quantity and value equal the sums of its entries. */
    async i2(orgId: string): Promise<InvariantRows> {
      return run(sql`
        with bad as (
          select p.id::text as ref,
                 jsonb_build_object('poolQty', p.on_hand_qty::text, 'entryQty', coalesce(e.q, 0)::text,
                                    'poolValue', p.total_value::text, 'entryValue', coalesce(e.v, 0)::text) as detail
          from inventory_cost_pools p
          left join (
            select pool_id, sum(qty_delta) as q, sum(value_delta) as v from inventory_cost_entries where org_id = ${orgId} group by pool_id
          ) e on e.pool_id = p.id
          where p.org_id = ${orgId} and (p.on_hand_qty <> coalesce(e.q, 0) or p.total_value <> coalesce(e.v, 0))
        )
        select ref, detail, count(*) over ()::text as total from bad order by ref limit ${LIMIT}`)
    },

    /**
     * I3. Every entry has value_after >= 0 and (qty_after = 0 implies value_after = 0), the running totals of the
     * deltas equal the stored after values, and seq has no gaps and ends at the pool seq.
     */
    async i3(orgId: string): Promise<InvariantRows> {
      return run(sql`
        with run as (
          select e.id, e.pool_id, e.seq, e.qty_after, e.value_after,
                 sum(e.qty_delta) over (partition by e.pool_id order by e.seq) as cq,
                 sum(e.value_delta) over (partition by e.pool_id order by e.seq) as cv
          from inventory_cost_entries e where e.org_id = ${orgId}
        ), entry_bad as (
          select id::text as ref,
                 jsonb_build_object('problem', 'ENTRY', 'poolId', pool_id::text, 'seq', seq::text,
                                    'valueAfter', value_after::text, 'qtyAfter', qty_after::text) as detail
          from run
          where value_after < 0 or (qty_after = 0 and value_after <> 0) or qty_after <> cq or value_after <> cv
        ), seq_bad as (
          select p.id::text as ref,
                 jsonb_build_object('problem', 'SEQ', 'poolSeq', p.seq::text, 'entries', coalesce(s.n, 0)::text,
                                    'maxSeq', coalesce(s.mx, 0)::text) as detail
          from inventory_cost_pools p
          left join (
            select pool_id, count(*) as n, max(seq) as mx, min(seq) as mn from inventory_cost_entries where org_id = ${orgId} group by pool_id
          ) s on s.pool_id = p.id
          where p.org_id = ${orgId}
            and (p.seq <> coalesce(s.mx, 0) or coalesce(s.n, 0) <> coalesce(s.mx, 0) or (s.n > 0 and s.mn <> 1))
        ), bad as (select * from entry_bad union all select * from seq_bad)
        select ref, detail, count(*) over ()::text as total from bad order by ref limit ${LIMIT}`)
    },

    /**
     * I4. Every value-in movement line (from a system counterparty location to a real one) has a cost entry or
     * a cost layer. Layers with no cost source are legacy rows: they are counted as skipped, not as failures.
     */
    async i4(orgId: string): Promise<InvariantRows> {
      const skippedRows = rowsOf<{ n: string }>(
        await db.execute(
          sql`select count(*)::text as n from inventory_cost_layers where org_id = ${orgId} and cost_source is null`
        )
      )
      return run(
        sql`
        with bad as (
          select l.id::text as ref,
                 jsonb_build_object('movementId', l.movement_id::text, 'itemId', l.item_id::text, 'quantity', l.quantity::text) as detail
          from stock_movement_lines l
          join warehouse_locations f on f.org_id = l.org_id and f.id = l.from_location_id and f.system_role is not null
          join warehouse_locations t on t.org_id = l.org_id and t.id = l.to_location_id and t.system_role is null
          where l.org_id = ${orgId}
            and not exists (select 1 from inventory_cost_entries e where e.org_id = l.org_id and e.movement_line_id = l.id)
            and not exists (select 1 from inventory_cost_layers y where y.org_id = l.org_id and y.source_movement_line_id = l.id)
        )
        select ref, detail, count(*) over ()::text as total from bad order by ref limit ${LIMIT}`,
        Number(skippedRows[0]?.n ?? 0)
      )
    },

    /**
     * I5. For stock movements posted by a sales delivery, inventory adjustment, purchase receipt, purchase return
     * or assembly order (not reversed): the net credit of the source document's journal on the Inventory account
     * equals the value the engine took out minus the value it took in. Comparison is per source document, not per
     * movement, because an assembly posts two movements (consume and produce) against one journal. A reversed
     * movement drops out with its journal; a journal failure rolls the whole posting back (R39), so a mismatch
     * here always means broken data.
     */
    async i5(orgId: string): Promise<InvariantRows> {
      return run(sql`
        with mv as (
          select m.id, m.source_id, m.source_type from stock_movements m
          where m.org_id = ${orgId} and m.reversal_of_id is null and m.source_id is not null
            and m.source_type in ('sales_delivery', 'inventory_adjustment', 'purchase_receipt', 'purchase_return',
                                  'assembly_order_consume', 'assembly_order_produce')
            and not exists (select 1 from stock_movements r where r.org_id = m.org_id and r.reversal_of_id = m.id)
        ), src as (
          select distinct source_id from mv
        ), lines as (
          select mv.source_id, l.id as line_id from mv join stock_movement_lines l on l.org_id = ${orgId} and l.movement_id = mv.id
        ), out_alloc as (
          select ln.source_id, sum(a.allocated_value) as v from lines ln
          join inventory_cost_allocations a on a.org_id = ${orgId} and a.outgoing_movement_line_id = ln.line_id and a.kind = 'ISSUE'
          group by ln.source_id
        ), out_entry as (
          select ln.source_id, sum(-e.value_delta) as v from lines ln
          join inventory_cost_entries e on e.org_id = ${orgId} and e.movement_line_id = ln.line_id and e.kind = 'ISSUE'
          group by ln.source_id
        ), in_layer as (
          select ln.source_id, sum(y.received_value) as v from lines ln
          join inventory_cost_layers y on y.org_id = ${orgId} and y.source_movement_line_id = ln.line_id
          group by ln.source_id
        ), in_entry as (
          select ln.source_id, sum(e.value_delta) as v from lines ln
          join inventory_cost_entries e on e.org_id = ${orgId} and e.movement_line_id = ln.line_id and e.kind in ('RECEIPT', 'REVERSAL_IN')
          group by ln.source_id
        ), jr as (
          select s.source_id, sum(jl.credit - jl.debit) as v from src s
          join journal_entries je on je.org_id = ${orgId} and je.source_id = s.source_id and je.reversal_of_id is null and je.status in ('POSTED', 'REVERSED')
          join journal_entry_lines jl on jl.org_id = ${orgId} and jl.journal_entry_id = je.id
          join accounts ac on ac.org_id = ${orgId} and ac.id = jl.account_id and ac.system_key = 'INVENTORY_ASSET'
          group by s.source_id
        ), cmp as (
          select s.source_id,
                 (select min(mv2.source_type) from mv mv2 where mv2.source_id = s.source_id) as source_type,
                 coalesce(oa.v, 0) + coalesce(oe.v, 0) - coalesce(il.v, 0) - coalesce(ie.v, 0) as engine_net,
                 coalesce(jr.v, 0) as journal_net
          from src s
          left join out_alloc oa on oa.source_id = s.source_id
          left join out_entry oe on oe.source_id = s.source_id
          left join in_layer il on il.source_id = s.source_id
          left join in_entry ie on ie.source_id = s.source_id
          left join jr on jr.source_id = s.source_id
        ), bad as (
          select source_id::text as ref,
                 jsonb_build_object('sourceType', source_type, 'sourceId', source_id::text,
                                    'engineNetOutMinor', engine_net::text, 'journalNetCreditMinor', journal_net::text) as detail
          from cmp where engine_net <> journal_net
        )
        select ref, detail, count(*) over ()::text as total from bad order by ref limit ${LIMIT}`)
    },

    /**
     * I6. A reversed entry pairs with its reversal: quantities net to zero. Values net to zero too when no other
     * entry of the pool sits between the pair (seq adjacent).
     */
    async i6(orgId: string): Promise<InvariantRows> {
      return run(sql`
        with pair as (
          select o.id as orig_id, r.id as rev_id, o.pool_id, o.seq as o_seq, r.seq as r_seq,
                 o.qty_delta + r.qty_delta as q_net, o.value_delta + r.value_delta as v_net,
                 (select count(*) from inventory_cost_entries x
                  where x.org_id = ${orgId} and x.pool_id = o.pool_id and x.seq > o.seq and x.seq < r.seq) as between_count
          from inventory_cost_entries r
          join inventory_cost_entries o on o.org_id = r.org_id and o.id = r.reverses_entry_id
          where r.org_id = ${orgId}
        ), bad as (
          select rev_id::text as ref,
                 jsonb_build_object('reverses', orig_id::text, 'qtyNet', q_net::text, 'valueNet', v_net::text,
                                    'entriesBetween', between_count::text) as detail
          from pair where q_net <> 0 or (between_count = 0 and v_net <> 0)
        )
        select ref, detail, count(*) over ()::text as total from bad order by ref limit ${LIMIT}`)
    },

    /**
     * I7 inputs: the Inventory account balance (debit minus credit, posted and reversed entries), stock
     * value, and whether the organization keeps a ledger at all (#1900: any journal entry in its
     * history, whatever its status — an organization that only ever drafted journals still keeps one).
     */
    async ledgerAndStockValue(
      orgId: string
    ): Promise<{ account: bigint; pools: bigint; layers: bigint; hasLedger: boolean }> {
      const rows = rowsOf<{ account: string; pools: string; layers: string; has_ledger: boolean }>(
        await db.execute(sql`
          select
            (select coalesce(sum(jl.debit) - sum(jl.credit), 0) from journal_entry_lines jl
               join journal_entries je on je.org_id = jl.org_id and je.id = jl.journal_entry_id and je.status in ('POSTED', 'REVERSED')
               join accounts ac on ac.org_id = jl.org_id and ac.id = jl.account_id and ac.system_key = 'INVENTORY_ASSET'
              where jl.org_id = ${orgId})::text as account,
            (select coalesce(sum(total_value), 0) from inventory_cost_pools where org_id = ${orgId})::text as pools,
            (select coalesce(sum(remaining_value), 0) from inventory_cost_layers where org_id = ${orgId})::text as layers,
            exists (select 1 from journal_entries je where je.org_id = ${orgId}) as has_ledger`)
      )
      const r = rows[0]
      return {
        account: BigInt(r?.account ?? "0"),
        pools: BigInt(r?.pools ?? "0"),
        layers: BigInt(r?.layers ?? "0"),
        hasLedger: r?.has_ledger ?? false,
      }
    },

    /**
     * Grouped forms of I1 to I7 for the scheduled check (#1640): one query per invariant across every
     * organization, returning the organization ids that fail it. The per-organization forms above cost
     * roughly 1 + 8 x organizations subrequests in one Worker invocation and threw "Too many
     * subrequests"; these cost a constant eight (the organization list plus I1 to I7) however many
     * organizations exist. Same predicates as the per-organization queries, with org_id carried through
     * instead of filtered on. Callers intersect with organizationsWithCostRecords(), because the
     * scheduled check only covers organizations that have cost records.
     */
    async failingOrganizationsByInvariant(): Promise<
      Record<"I1" | "I2" | "I3" | "I4" | "I5" | "I6" | "I7", GroupedInvariantResult>
    > {
      const orgsOf = async (query: SQL): Promise<string[]> =>
        rowsOf<{ org_id: string }>(await db.execute(query)).map((r) => r.org_id)
      const [i1, i2, i3, i4, i5, i6, i7] = await Promise.allSettled([
        orgsOf(sql`
          with stock as (
            select org_id, item_id, sum(on_hand_qty) as qty from inventory_items group by org_id, item_id
          ), wac as (
            select i.org_id
            from items i
            left join inventory_cost_pools p on p.org_id = i.org_id and p.item_id = i.id and p.scope_warehouse_id is null
            left join stock s on s.org_id = i.org_id and s.item_id = i.id
            where (i.inventory_valuation_method = 'weighted_average' or p.id is not null)
              and coalesce(p.on_hand_qty, 0) <> coalesce(s.qty, 0)
          ), fifo as (
            select ii.org_id
            from inventory_items ii
            join items i on i.org_id = ii.org_id and i.id = ii.item_id
            left join (
              select org_id, inventory_item_id, sum(remaining_qty) as qty from inventory_cost_layers
              group by org_id, inventory_item_id
            ) l on l.org_id = ii.org_id and l.inventory_item_id = ii.id
            where i.inventory_valuation_method = 'fifo' and coalesce(l.qty, 0) <> ii.on_hand_qty
          ), bad as (select org_id from wac union all select org_id from fifo)
          select distinct org_id from bad`),
        orgsOf(sql`
          select distinct p.org_id
          from inventory_cost_pools p
          left join (
            select org_id, pool_id, sum(qty_delta) as q, sum(value_delta) as v from inventory_cost_entries
            group by org_id, pool_id
          ) e on e.org_id = p.org_id and e.pool_id = p.id
          where p.on_hand_qty <> coalesce(e.q, 0) or p.total_value <> coalesce(e.v, 0)`),
        orgsOf(sql`
          with run as (
            select e.org_id, e.pool_id, e.seq, e.qty_after, e.value_after,
                   sum(e.qty_delta) over (partition by e.pool_id order by e.seq) as cq,
                   sum(e.value_delta) over (partition by e.pool_id order by e.seq) as cv
            from inventory_cost_entries e
          ), entry_bad as (
            select org_id from run
            where value_after < 0 or (qty_after = 0 and value_after <> 0) or qty_after <> cq or value_after <> cv
          ), seq_bad as (
            select p.org_id
            from inventory_cost_pools p
            left join (
              select org_id, pool_id, count(*) as n, max(seq) as mx, min(seq) as mn from inventory_cost_entries
              group by org_id, pool_id
            ) s on s.org_id = p.org_id and s.pool_id = p.id
            where p.seq <> coalesce(s.mx, 0) or coalesce(s.n, 0) <> coalesce(s.mx, 0) or (s.n > 0 and s.mn <> 1)
          ), bad as (select org_id from entry_bad union all select org_id from seq_bad)
          select distinct org_id from bad`),
        orgsOf(sql`
          select distinct l.org_id
          from stock_movement_lines l
          join warehouse_locations f on f.org_id = l.org_id and f.id = l.from_location_id and f.system_role is not null
          join warehouse_locations t on t.org_id = l.org_id and t.id = l.to_location_id and t.system_role is null
          where not exists (select 1 from inventory_cost_entries e where e.org_id = l.org_id and e.movement_line_id = l.id)
            and not exists (select 1 from inventory_cost_layers y where y.org_id = l.org_id and y.source_movement_line_id = l.id)`),
        orgsOf(sql`
          with mv as (
            select m.org_id, m.id, m.source_id, m.source_type from stock_movements m
            where m.reversal_of_id is null and m.source_id is not null
              and m.source_type in ('sales_delivery', 'inventory_adjustment', 'purchase_receipt', 'purchase_return',
                                    'assembly_order_consume', 'assembly_order_produce')
              and not exists (select 1 from stock_movements r where r.org_id = m.org_id and r.reversal_of_id = m.id)
          ), src as (
            select distinct org_id, source_id from mv
          ), lines as (
            select mv.org_id, mv.source_id, l.id as line_id from mv
            join stock_movement_lines l on l.org_id = mv.org_id and l.movement_id = mv.id
          ), out_alloc as (
            select ln.org_id, ln.source_id, sum(a.allocated_value) as v from lines ln
            join inventory_cost_allocations a on a.org_id = ln.org_id and a.outgoing_movement_line_id = ln.line_id and a.kind = 'ISSUE'
            group by ln.org_id, ln.source_id
          ), out_entry as (
            select ln.org_id, ln.source_id, sum(-e.value_delta) as v from lines ln
            join inventory_cost_entries e on e.org_id = ln.org_id and e.movement_line_id = ln.line_id and e.kind = 'ISSUE'
            group by ln.org_id, ln.source_id
          ), in_layer as (
            select ln.org_id, ln.source_id, sum(y.received_value) as v from lines ln
            join inventory_cost_layers y on y.org_id = ln.org_id and y.source_movement_line_id = ln.line_id
            group by ln.org_id, ln.source_id
          ), in_entry as (
            select ln.org_id, ln.source_id, sum(e.value_delta) as v from lines ln
            join inventory_cost_entries e on e.org_id = ln.org_id and e.movement_line_id = ln.line_id
              and e.kind in ('RECEIPT', 'REVERSAL_IN')
            group by ln.org_id, ln.source_id
          ), jr as (
            select s.org_id, s.source_id, sum(jl.credit - jl.debit) as v from src s
            join journal_entries je on je.org_id = s.org_id and je.source_id = s.source_id
              and je.reversal_of_id is null and je.status in ('POSTED', 'REVERSED')
            join journal_entry_lines jl on jl.org_id = s.org_id and jl.journal_entry_id = je.id
            join accounts ac on ac.org_id = s.org_id and ac.id = jl.account_id and ac.system_key = 'INVENTORY_ASSET'
            group by s.org_id, s.source_id
          ), cmp as (
            select s.org_id,
                   coalesce(oa.v, 0) + coalesce(oe.v, 0) - coalesce(il.v, 0) - coalesce(ie.v, 0) as engine_net,
                   coalesce(jr.v, 0) as journal_net
            from src s
            left join out_alloc oa on oa.org_id = s.org_id and oa.source_id = s.source_id
            left join out_entry oe on oe.org_id = s.org_id and oe.source_id = s.source_id
            left join in_layer il on il.org_id = s.org_id and il.source_id = s.source_id
            left join in_entry ie on ie.org_id = s.org_id and ie.source_id = s.source_id
            left join jr on jr.org_id = s.org_id and jr.source_id = s.source_id
          )
          select distinct org_id from cmp where engine_net <> journal_net`),
        orgsOf(sql`
          with pair as (
            select r.org_id,
                   o.qty_delta + r.qty_delta as q_net, o.value_delta + r.value_delta as v_net,
                   (select count(*) from inventory_cost_entries x
                    where x.org_id = r.org_id and x.pool_id = o.pool_id and x.seq > o.seq and x.seq < r.seq) as between_count
            from inventory_cost_entries r
            join inventory_cost_entries o on o.org_id = r.org_id and o.id = r.reverses_entry_id
          )
          select distinct org_id from pair where q_net <> 0 or (between_count = 0 and v_net <> 0)`),
        orgsOf(sql`
          with orgs as (
            select org_id from inventory_cost_pools union select org_id from inventory_cost_layers
          ), account as (
            select jl.org_id, sum(jl.debit) - sum(jl.credit) as v
            from journal_entry_lines jl
            join journal_entries je on je.org_id = jl.org_id and je.id = jl.journal_entry_id
              and je.status in ('POSTED', 'REVERSED')
            join accounts ac on ac.org_id = jl.org_id and ac.id = jl.account_id and ac.system_key = 'INVENTORY_ASSET'
            group by jl.org_id
          ), pools as (
            select org_id, sum(total_value) as v from inventory_cost_pools group by org_id
          ), layers as (
            select org_id, sum(remaining_value) as v from inventory_cost_layers group by org_id
          )
          select o.org_id from orgs o
          left join account a on a.org_id = o.org_id
          left join pools p on p.org_id = o.org_id
          left join layers l on l.org_id = o.org_id
          -- #1900: no journal entries in the organization's history means it keeps no ledger, so I7
          -- does not apply to it (same scope as the per-organization check). Any journal history at
          -- all keeps the organization in scope, accounting module on or off.
          where coalesce(a.v, 0) <> coalesce(p.v, 0) + coalesce(l.v, 0)
            and exists (select 1 from journal_entries je where je.org_id = o.org_id)`),
      ])
      const settled = (r: PromiseSettledResult<string[]>): GroupedInvariantResult =>
        r.status === "fulfilled"
          ? { status: "fulfilled", orgIds: r.value }
          : { status: "rejected", reason: r.reason instanceof Error ? r.reason.message : String(r.reason) }
      return { I1: settled(i1), I2: settled(i2), I3: settled(i3), I4: settled(i4), I5: settled(i5), I6: settled(i6), I7: settled(i7) }
    },

    /**
     * Organizations that are out of scope for an invariant, with the reason (#1918). Today only I7 has
     * a skip rule: an organization with no journal entries in its history keeps no ledger, so I7 has
     * nothing to compare the stock value against (#1900). The scheduled check states these beside
     * `checked`, so a reader can tell "checked and clean" from "never in scope, and why".
     *
     * Same predicate as the I7 branch of `failingOrganizationsByInvariant`, negated on the journal
     * existence test, so the two can never disagree about which organizations are in scope.
     */
    async skippedOrganizations(): Promise<{ orgId: string; invariant: "I7"; reason: string }[]> {
      const rows = rowsOf<{ org_id: string }>(
        await db.execute(sql`
          with orgs as (
            select org_id from inventory_cost_pools union select org_id from inventory_cost_layers
          ), account as (
            select jl.org_id, sum(jl.debit) - sum(jl.credit) as v
            from journal_entry_lines jl
            join journal_entries je on je.org_id = jl.org_id and je.id = jl.journal_entry_id
              and je.status in ('POSTED', 'REVERSED')
            join accounts ac on ac.org_id = jl.org_id and ac.id = jl.account_id and ac.system_key = 'INVENTORY_ASSET'
            group by jl.org_id
          ), pools as (
            select org_id, sum(total_value) as v from inventory_cost_pools group by org_id
          ), layers as (
            select org_id, sum(remaining_value) as v from inventory_cost_layers group by org_id
          )
          select o.org_id from orgs o
          left join account a on a.org_id = o.org_id
          left join pools p on p.org_id = o.org_id
          left join layers l on l.org_id = o.org_id
          where coalesce(a.v, 0) <> coalesce(p.v, 0) + coalesce(l.v, 0)
            and not exists (select 1 from journal_entries je where je.org_id = o.org_id)
          order by o.org_id`)
      )
      return rows.map((r) => ({
        orgId: r.org_id,
        invariant: "I7" as const,
        reason: "no journal entries in the organization's history, so I7 has no ledger to compare the stock value against",
      }))
    },

    /** Organizations that have any cost record, for the scheduled check. */
    async organizationsWithCostRecords(): Promise<string[]> {
      const rows = rowsOf<{ org_id: string }>(
        await db.execute(sql`
          select org_id from inventory_cost_pools union select org_id from inventory_cost_layers order by 1`)
      )
      return rows.map((r) => r.org_id)
    },
  }
}

export type ReconciliationRepository = ReturnType<typeof createReconciliationRepository>
