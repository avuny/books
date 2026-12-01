import { sql } from "drizzle-orm"
import type { DB } from "@avuny/db"
import type { CostLedgerQuery, ValuationQuery } from "@avuny/contracts"
import { rowsOf } from "./reconciliation.repository.js"

type ValRow = {
  item_id: string
  item_name: string | null
  method: "fifo" | "weighted_average"
  warehouse_id: string | null
  qty: string
  value: string
}

/** Read only queries behind the valuation report, the cost ledger and the legacy review list (SPEC section 10). */
export function createReportsRepository({ db }: { db: DB }) {
  return {
    /**
     * Stock value per item. Weighted average: the pool (organization wide), or for a past date the last entry up
     * to the end of that day. FIFO: layers per warehouse; for a past date a layer counts what it received by then
     * minus the allocations posted by then (issue allocations by the movement date, conversion allocations by the
     * conversion entry date).
     */
    async valuation(orgId: string, q: ValuationQuery) {
      const asOfEnd = q.asOf ? `${q.asOf}T23:59:59.999Z` : null
      const itemFilter = q.itemId ? sql`and i.id = ${q.itemId}` : sql``
      const wac =
        q.method === "fifo" || q.warehouseId
          ? sql`select null::uuid as item_id, null::text as item_name, null::text as method, null::uuid as warehouse_id, null::text as qty, null::text as value where false`
          : asOfEnd
            ? sql`
              select i.id as item_id, i.name as item_name, 'weighted_average'::text as method, null::uuid as warehouse_id,
                     e.qty_after::text as qty, e.value_after::text as value
              from items i
              join lateral (
                select qty_after, value_after from inventory_cost_entries x
                where x.org_id = ${orgId} and x.item_id = i.id and x.effective_at <= ${asOfEnd}::timestamptz
                order by x.seq desc limit 1
              ) e on true
              where i.org_id = ${orgId} ${itemFilter}`
            : sql`
              select i.id as item_id, i.name as item_name, 'weighted_average'::text as method, null::uuid as warehouse_id,
                     p.on_hand_qty::text as qty, p.total_value::text as value
              from inventory_cost_pools p join items i on i.org_id = p.org_id and i.id = p.item_id
              where p.org_id = ${orgId} and p.scope_warehouse_id is null ${itemFilter}`
      const fifoWarehouse = q.warehouseId ? sql`and ii.warehouse_id = ${q.warehouseId}` : sql``
      const fifo =
        q.method === "weighted_average"
          ? sql`select null::uuid as item_id, null::text as item_name, null::text as method, null::uuid as warehouse_id, null::text as qty, null::text as value where false`
          : asOfEnd
            ? sql`
              select i.id as item_id, i.name as item_name, 'fifo'::text as method, ii.warehouse_id,
                     sum(l.received_qty - coalesce(a.q, 0))::text as qty, sum(l.received_value - coalesce(a.v, 0))::text as value
              from inventory_cost_layers l
              join inventory_items ii on ii.org_id = l.org_id and ii.id = l.inventory_item_id
              join items i on i.org_id = l.org_id and i.id = l.item_id
              left join lateral (
                select sum(al.allocated_qty) as q, sum(al.allocated_value) as v
                from inventory_cost_allocations al
                left join stock_movement_lines ml on ml.org_id = al.org_id and ml.id = al.outgoing_movement_line_id
                left join stock_movements mm on mm.org_id = ml.org_id and mm.id = ml.movement_id
                left join inventory_cost_entries ce on ce.org_id = al.org_id and ce.id = al.conversion_entry_id
                where al.org_id = ${orgId} and al.cost_layer_id = l.id
                  and coalesce(mm.posted_at, ce.effective_at) <= ${asOfEnd}::timestamptz
              ) a on true
              where l.org_id = ${orgId} and l.received_at <= ${asOfEnd}::timestamptz and i.inventory_valuation_method = 'fifo' ${itemFilter} ${fifoWarehouse}
              group by i.id, i.name, ii.warehouse_id
              having sum(l.received_qty - coalesce(a.q, 0)) <> 0 or sum(l.received_value - coalesce(a.v, 0)) <> 0`
            : sql`
              select i.id as item_id, i.name as item_name, 'fifo'::text as method, ii.warehouse_id,
                     sum(l.remaining_qty)::text as qty, sum(l.remaining_value)::text as value
              from inventory_cost_layers l
              join inventory_items ii on ii.org_id = l.org_id and ii.id = l.inventory_item_id
              join items i on i.org_id = l.org_id and i.id = l.item_id
              where l.org_id = ${orgId} and i.inventory_valuation_method = 'fifo' ${itemFilter} ${fifoWarehouse}
              group by i.id, i.name, ii.warehouse_id
              having sum(l.remaining_qty) <> 0 or sum(l.remaining_value) <> 0`
      const rows = rowsOf<ValRow>(
        await db.execute(sql`select * from (${wac} union all ${fifo}) v order by item_name nulls last, item_id`)
      )
      return rows.map((r) => ({
        itemId: r.item_id,
        itemName: r.item_name,
        method: r.method,
        warehouseId: r.warehouse_id,
        qty: r.qty,
        valueMinor: r.value,
      }))
    },

    /** The weighted average cost ledger (pool entries), newest first, with the SPEC report filters. */
    async ledger(orgId: string, q: CostLedgerQuery) {
      const conds = [sql`e.org_id = ${orgId}`]
      if (q.itemId) conds.push(sql`e.item_id = ${q.itemId}`)
      if (q.kind) conds.push(sql`e.kind = ${q.kind}`)
      if (q.zeroCostOnly) conds.push(sql`e.is_zero_cost`)
      if (q.backdatedOnly) conds.push(sql`e.is_backdated`)
      if (q.from) conds.push(sql`e.effective_at >= ${`${q.from}T00:00:00.000Z`}::timestamptz`)
      if (q.to) conds.push(sql`e.effective_at <= ${`${q.to}T23:59:59.999Z`}::timestamptz`)
      const where = sql.join(conds, sql` and `)
      const rows = rowsOf<Record<string, string | boolean | number | null>>(
        await db.execute(sql`
          select e.id::text as id, e.pool_id::text as pool_id, e.item_id::text as item_id, i.name as item_name, e.seq::int as seq,
                 e.kind::text as kind, to_char(e.effective_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as effective_at,
                 e.qty_delta::text as qty_delta, e.value_delta::text as value_delta,
                 e.qty_after::text as qty_after, e.value_after::text as value_after,
                 e.cost_source::text as cost_source, e.is_zero_cost, e.zero_cost_reason, e.is_backdated,
                 e.movement_line_id::text as movement_line_id, count(*) over ()::int as total
          from inventory_cost_entries e join items i on i.org_id = e.org_id and i.id = e.item_id
          where ${where}
          order by e.effective_at desc, e.pool_id, e.seq desc
          limit ${q.limit} offset ${q.offset}`)
      )
      return {
        total: rows.length === 0 ? 0 : Number(rows[0]!.total),
        items: rows.map((r) => ({
          id: r.id as string,
          poolId: r.pool_id as string,
          itemId: r.item_id as string,
          itemName: (r.item_name as string | null) ?? null,
          seq: Number(r.seq),
          kind: r.kind as never,
          effectiveAt: r.effective_at as string,
          qtyDelta: r.qty_delta as string,
          valueDeltaMinor: r.value_delta as string,
          qtyAfter: r.qty_after as string,
          valueAfterMinor: r.value_after as string,
          costSource: r.cost_source as string,
          isZeroCost: Boolean(r.is_zero_cost),
          zeroCostReason: (r.zero_cost_reason as string | null) ?? null,
          isBackdated: Boolean(r.is_backdated),
          movementLineId: (r.movement_line_id as string | null) ?? null,
        })),
      }
    },

    /** FIFO layers with no cost source (legacy) or flagged `needs_review` by the backfill report. */
    async legacyReview(orgId: string, limit: number, offset: number) {
      const rows = rowsOf<Record<string, string | boolean | number | null>>(
        await db.execute(sql`
          select l.id::text as layer_id, l.item_id::text as item_id, i.name as item_name, l.received_qty::text as received_qty,
                 l.remaining_qty::text as remaining_qty, l.received_value::text as received_value,
                 to_char(l.received_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as received_at,
                 l.needs_review, (l.cost_source is not null) as has_cost_source, count(*) over ()::int as total
          from inventory_cost_layers l join items i on i.org_id = l.org_id and i.id = l.item_id
          where l.org_id = ${orgId} and (l.needs_review or l.cost_source is null)
          order by l.received_at, l.id limit ${limit} offset ${offset}`)
      )
      return {
        total: rows.length === 0 ? 0 : Number(rows[0]!.total),
        items: rows.map((r) => ({
          layerId: r.layer_id as string,
          itemId: r.item_id as string,
          itemName: (r.item_name as string | null) ?? null,
          receivedQty: r.received_qty as string,
          remainingQty: r.remaining_qty as string,
          receivedValueMinor: r.received_value as string,
          receivedAt: r.received_at as string,
          needsReview: Boolean(r.needs_review),
          hasCostSource: Boolean(r.has_cost_source),
        })),
      }
    },
  }
}

export type ReportsRepository = ReturnType<typeof createReportsRepository>
