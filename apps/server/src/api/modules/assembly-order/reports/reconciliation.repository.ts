import { sql, type SQL } from "drizzle-orm"
import type { DB } from "@avuny/db"
import { ASSEMBLY_RECONCILIATION_OFFENDER_LIMIT } from "@avuny/contracts"

/** `db.execute` returns `{ rows }` on the pg drivers and the bare array on others. */
const rowsOf = <T>(res: unknown): T[] =>
  (Array.isArray(res) ? res : ((res as { rows?: T[] }).rows ?? [])) as T[]

export type InvariantRows = {
  count: number
  skipped: number
  offenders: { ref: string; detail: Record<string, string | null> }[]
}

type Raw = { ref: string; detail: Record<string, string | null>; total: string }

/** Coalesce helper: two nullable batch ids match when both are null. */
const NO_BATCH = sql.raw("'00000000-0000-0000-0000-000000000000'::uuid")

/**
 * Read only SQL for the assembly reconciliation invariants (SPEC section 10, AC15). Every query is
 * scoped to one organization and returns the full offender count plus the first rows. Nothing here
 * writes: a failing invariant is reported, never repaired.
 */
export function createAssemblyReconciliationRepository({ db }: { db: DB }) {
  const run = async (query: SQL, skipped = 0): Promise<InvariantRows> => {
    const rows = rowsOf<Raw>(await db.execute(query))
    return {
      count: rows.length === 0 ? 0 : Number(rows[0]!.total),
      skipped,
      offenders: rows.map((r) => ({ ref: r.ref, detail: r.detail })),
    }
  }
  const LIMIT = sql.raw(String(ASSEMBLY_RECONCILIATION_OFFENDER_LIMIT))

  return {
    /**
     * I1. For every POSTED order the sum of the consumption values plus the additional cost equals the
     * value the engine recorded for the produce movement line: the received value of the output layer on a
     * FIFO item, or the value of the produce cost entry on a weighted average item (which has no layer).
     */
    async i1(orgId: string): Promise<InvariantRows> {
      return run(sql`
        with consumption as (
          select c.assembly_order_id, sum(c.value_minor) as v
          from assembly_order_consumptions c where c.org_id = ${orgId} group by 1
        ), layer_value as (
          select l.source_movement_line_id as movement_line_id, sum(l.received_value) as v
          from inventory_cost_layers l where l.org_id = ${orgId} group by 1
        ), entry_value as (
          select e.movement_line_id, sum(e.value_delta) as v
          from inventory_cost_entries e where e.org_id = ${orgId} group by 1
        ), bad as (
          select o.id::text as ref,
                 jsonb_build_object(
                   'orderNumber', o.number,
                   'consumptionValue', coalesce(c.v, 0)::text,
                   'additionalCost', o.additional_cost_minor::text,
                   'outputValue', coalesce(lv.v, ev.v, 0)::text,
                   'source', case when lv.v is not null then 'layer' when ev.v is not null then 'entry' else 'missing' end
                 ) as detail
          from assembly_orders o
          join assembly_order_outputs oo on oo.org_id = o.org_id and oo.assembly_order_id = o.id
          left join consumption c on c.assembly_order_id = o.id
          left join layer_value lv on lv.movement_line_id = oo.result_movement_line_id
          left join entry_value ev on ev.movement_line_id = oo.result_movement_line_id
          where o.org_id = ${orgId} and o.status = 'POSTED'
            and coalesce(c.v, 0) + o.additional_cost_minor <> coalesce(lv.v, ev.v, 0)
        )
        select ref, detail, count(*) over ()::text as total from bad order by ref limit ${LIMIT}`)
    },

    /**
     * I2. Every consumption row matches the movement line it came from (item, batch, quantity), and the
     * produce movement line carries the output base quantity. Movement lines are immutable, so reversed
     * orders are checked too.
     */
    async i2(orgId: string): Promise<InvariantRows> {
      return run(sql`
        with consume_bad as (
          select c.id::text as ref,
                 jsonb_build_object('problem', 'CONSUME', 'orderNumber', o.number, 'itemId', c.item_id::text,
                                    'consumptionQty', c.base_qty::text, 'movementQty', coalesce(l.quantity, 0)::text,
                                    'batchMatches', (coalesce(l.batch_id, ${NO_BATCH}) = coalesce(c.batch_id, ${NO_BATCH}))::text) as detail
          from assembly_order_consumptions c
          join assembly_orders o on o.org_id = c.org_id and o.id = c.assembly_order_id
          left join stock_movement_lines l on l.org_id = c.org_id and l.id = c.movement_line_id
          where c.org_id = ${orgId}
            and (l.id is null or l.quantity <> c.base_qty or l.item_id <> c.item_id
                 or coalesce(l.batch_id, ${NO_BATCH}) <> coalesce(c.batch_id, ${NO_BATCH}))
        ), produce_bad as (
          select oo.id::text as ref,
                 jsonb_build_object('problem', 'PRODUCE', 'orderNumber', o.number, 'outputQty', oo.base_qty::text,
                                    'movementQty', coalesce(l.quantity, 0)::text) as detail
          from assembly_order_outputs oo
          join assembly_orders o on o.org_id = oo.org_id and o.id = oo.assembly_order_id
          left join stock_movement_lines l on l.org_id = oo.org_id and l.id = oo.result_movement_line_id
          where oo.org_id = ${orgId} and o.status in ('POSTED', 'REVERSED')
            and (l.id is null or l.quantity <> oo.base_qty)
        ), bad as (select * from consume_bad union all select * from produce_bad)
        select ref, detail, count(*) over ()::text as total from bad order by ref limit ${LIMIT}`)
    },

    /**
     * I3. On a POSTED order the layer allocations of the consume lines add up to the consumption values.
     * FIFO only: a weighted average item consumes from its pool and writes no allocation. Reversed orders
     * are left out on purpose, the reversal deletes the allocations by design.
     */
    async i3(orgId: string): Promise<InvariantRows> {
      return run(sql`
        with fifo_consumption as (
          select c.assembly_order_id, sum(c.value_minor) as v
          from assembly_order_consumptions c
          join items i on i.org_id = c.org_id and i.id = c.item_id
          where c.org_id = ${orgId} and i.inventory_valuation_method = 'fifo'
          group by 1
        ), fifo_allocations as (
          select c.assembly_order_id, sum(a.allocated_value) as v
          from assembly_order_consumptions c
          join items i on i.org_id = c.org_id and i.id = c.item_id
          join inventory_cost_allocations a on a.org_id = c.org_id and a.outgoing_movement_line_id = c.movement_line_id
          where c.org_id = ${orgId} and i.inventory_valuation_method = 'fifo'
          group by 1
        ), bad as (
          select o.id::text as ref,
                 jsonb_build_object('orderNumber', o.number, 'allocatedValue', coalesce(a.v, 0)::text,
                                    'consumptionValue', coalesce(c.v, 0)::text) as detail
          from assembly_orders o
          left join fifo_allocations a on a.assembly_order_id = o.id
          left join fifo_consumption c on c.assembly_order_id = o.id
          where o.org_id = ${orgId} and o.status = 'POSTED' and coalesce(a.v, 0) <> coalesce(c.v, 0)
        )
        select ref, detail, count(*) over ()::text as total from bad order by ref limit ${LIMIT}`)
    },

    /**
     * I4. The additional cost journal equals the additional cost and is balanced, and an order without
     * additional cost has no journal at all.
     */
    async i4(orgId: string): Promise<InvariantRows> {
      return run(sql`
        with journal as (
          select jl.journal_entry_id, sum(jl.debit) as d, sum(jl.credit) as c, count(*) as n
          from journal_entry_lines jl where jl.org_id = ${orgId} group by 1
        ), bad as (
          select o.id::text as ref,
                 jsonb_build_object('orderNumber', o.number, 'additionalCost', o.additional_cost_minor::text,
                                    'journalId', coalesce(o.journal_entry_id::text, ''), 'debit', coalesce(j.d, 0)::text,
                                    'credit', coalesce(j.c, 0)::text, 'lines', coalesce(j.n, 0)::text) as detail
          from assembly_orders o
          left join journal j on j.journal_entry_id = o.journal_entry_id
          where o.org_id = ${orgId} and o.status in ('POSTED', 'REVERSED')
            and ((o.additional_cost_minor > 0
                  and (o.journal_entry_id is null or coalesce(j.d, 0) <> o.additional_cost_minor
                       or coalesce(j.d, 0) <> coalesce(j.c, 0)))
                 or (o.additional_cost_minor = 0 and o.journal_entry_id is not null))
        )
        select ref, detail, count(*) over ()::text as total from bad order by ref limit ${LIMIT}`)
    },

    /**
     * I5. A REVERSED order left nothing behind: no allocation on its consume lines, the output layer back at
     * zero remaining, and a reversing journal entry that swaps the original's debits and credits. A weighted
     * average output has no layer, so that part is skipped for it.
     */
    async i5(orgId: string): Promise<InvariantRows> {
      return run(sql`
        with reversed_orders as (
          select * from assembly_orders where org_id = ${orgId} and status = 'REVERSED'
        ), allocation_left as (
          select c.id::text as ref,
                 jsonb_build_object('problem', 'ALLOCATION_LEFT', 'orderNumber', o.number,
                                    'consumptionId', c.id::text, 'allocations', count(a.id)::text) as detail
          from reversed_orders o
          join assembly_order_consumptions c on c.org_id = o.org_id and c.assembly_order_id = o.id
          join inventory_cost_allocations a on a.org_id = c.org_id and a.outgoing_movement_line_id = c.movement_line_id
          group by o.number, c.id
        ), output_layer as (
          select oo.id::text as ref,
                 jsonb_build_object('problem', 'OUTPUT_LAYER', 'orderNumber', o.number,
                                    'remainingQty', l.remaining_qty::text, 'remainingValue', l.remaining_value::text) as detail
          from reversed_orders o
          join assembly_order_outputs oo on oo.org_id = o.org_id and oo.assembly_order_id = o.id
          join inventory_cost_layers l on l.org_id = o.org_id and l.id = oo.result_cost_layer_id
          where l.remaining_qty <> 0 or l.remaining_value <> 0
        ), journal_pair as (
          select o.id::text as ref,
                 jsonb_build_object('problem', 'JOURNAL_PAIR', 'orderNumber', o.number,
                                    'reversalFound', (rev.id is not null)::text,
                                    'originalDebit', coalesce(orig.d, 0)::text, 'originalCredit', coalesce(orig.c, 0)::text,
                                    'reversalDebit', coalesce(revt.d, 0)::text, 'reversalCredit', coalesce(revt.c, 0)::text) as detail
          from reversed_orders o
          left join journal_entries rev on rev.org_id = o.org_id and rev.reversal_of_id = o.journal_entry_id
          left join (
            select jl.journal_entry_id, sum(jl.debit) as d, sum(jl.credit) as c
            from journal_entry_lines jl where jl.org_id = ${orgId} group by 1
          ) orig on orig.journal_entry_id = o.journal_entry_id
          left join (
            select jl.journal_entry_id, sum(jl.debit) as d, sum(jl.credit) as c
            from journal_entry_lines jl where jl.org_id = ${orgId} group by 1
          ) revt on revt.journal_entry_id = rev.id
          where o.journal_entry_id is not null
            and (rev.id is null or coalesce(orig.d, 0) <> coalesce(revt.c, 0) or coalesce(orig.c, 0) <> coalesce(revt.d, 0))
        ), bad as (select * from allocation_left union all select * from output_layer union all select * from journal_pair)
        select ref, detail, count(*) over ()::text as total from bad order by ref limit ${LIMIT}`)
    },

    /**
     * I6. Stock on hand equals the movement ledger for the items and batches the orders touched: per inventory
     * item and location, per batch, and a ledger balance with no stock row behind it. The ledger is the sum of
     * the movement lines into and out of stockable locations.
     */
    async i6(orgId: string): Promise<InvariantRows> {
      return run(sql`
        with touched as (
          select distinct c.item_id from assembly_order_consumptions c where c.org_id = ${orgId}
          union
          select distinct oo.item_id from assembly_order_outputs oo where oo.org_id = ${orgId}
        ), mv as (
          select l.item_id, l.batch_id, l.to_location_id as location_id, l.quantity as q
          from stock_movement_lines l
          join warehouse_locations wl on wl.org_id = l.org_id and wl.id = l.to_location_id
          where l.org_id = ${orgId} and wl.is_stockable
          union all
          select l.item_id, l.batch_id, l.from_location_id, -l.quantity
          from stock_movement_lines l
          join warehouse_locations wl on wl.org_id = l.org_id and wl.id = l.from_location_id
          where l.org_id = ${orgId} and wl.is_stockable
        ), led as (
          select item_id, batch_id, location_id, sum(q) as q from mv group by 1, 2, 3
        ), led_item as (
          -- The inventory item row is the total at its location, so a batch tracked item adds up its batches.
          select item_id, location_id, sum(q) as q from led group by 1, 2
        ), item_bad as (
          select ii.id::text as ref,
                 jsonb_build_object('problem', 'ITEM', 'itemId', ii.item_id::text, 'locationId', ii.location_id::text,
                                    'stockQty', ii.on_hand_qty::text, 'ledgerQty', coalesce(l.q, 0)::text) as detail
          from inventory_items ii
          left join led_item l on l.item_id = ii.item_id and l.location_id = ii.location_id
          where ii.org_id = ${orgId} and ii.item_id in (select item_id from touched)
            and ii.on_hand_qty <> coalesce(l.q, 0)
        ), batch_bad as (
          select ib.id::text as ref,
                 jsonb_build_object('problem', 'BATCH', 'itemId', ib.item_id::text, 'batchId', ib.batch_id::text,
                                    'locationId', ii.location_id::text, 'stockQty', ib.on_hand_qty::text,
                                    'ledgerQty', coalesce(l.q, 0)::text) as detail
          from inventory_item_batches ib
          join inventory_items ii on ii.org_id = ib.org_id and ii.id = ib.inventory_item_id
          left join led l on l.item_id = ib.item_id and l.batch_id = ib.batch_id and l.location_id = ii.location_id
          where ib.org_id = ${orgId} and ib.item_id in (select item_id from touched)
            and ib.on_hand_qty <> coalesce(l.q, 0)
        ), ledger_bad as (
          select (l.item_id::text || ':' || l.location_id::text || ':' || coalesce(l.batch_id::text, '-')) as ref,
                 jsonb_build_object('problem', 'LEDGER', 'itemId', l.item_id::text, 'locationId', l.location_id::text,
                                    'batchId', l.batch_id::text, 'stockQty', '0', 'ledgerQty', l.q::text) as detail
          from led l
          where l.q <> 0 and l.item_id in (select item_id from touched)
            and not exists (
              select 1 from inventory_items ii
              where ii.org_id = ${orgId} and ii.item_id = l.item_id and ii.location_id = l.location_id
                and (l.batch_id is null or exists (
                  select 1 from inventory_item_batches ib
                  where ib.org_id = ii.org_id and ib.inventory_item_id = ii.id and ib.batch_id = l.batch_id))
            )
        ), bad as (select * from item_bad union all select * from batch_bad union all select * from ledger_bad)
        select ref, detail, count(*) over ()::text as total from bad order by ref limit ${LIMIT}`)
    },

    /** Organizations that have at least one assembly order: the scheduled check runs on those only. */
    async organizationsWithAssemblyOrders(): Promise<string[]> {
      const rows = rowsOf<{ org_id: string }>(
        await db.execute(sql`select distinct org_id from assembly_orders order by 1`)
      )
      return rows.map((r) => r.org_id)
    },
  }
}

export type AssemblyReconciliationRepository = ReturnType<typeof createAssemblyReconciliationRepository>
