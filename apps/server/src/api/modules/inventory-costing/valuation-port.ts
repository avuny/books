import { sql } from "drizzle-orm"
import type { DB } from "@avuny/db"
import type { CostingValuation, CostingValuationQuery } from "@avuny/contracts"

/** `db.execute` returns `{ rows }` on the pg drivers and the bare array on others. */
const rowsOf = <T>(res: unknown): T[] =>
  (Array.isArray(res) ? res : ((res as { rows?: T[] }).rows ?? [])) as T[]

type RawRow = Record<string, string | boolean | null>

/**
 * Read-only valuation port for the import/migration reconciliation (data-exchange, Bot-004): the
 * books' valuation for ONE item at a location, warehouse or organization scope, current or as of a
 * date. Nothing here writes.
 *
 * Exactness (per the #479 reconciliation decision):
 * - FIFO: exact at every scope. Layers are per inventory item (per location); a past date replays
 *   what each layer had received by then minus the allocations posted by then (issue allocations by
 *   the movement date, conversion allocations by the conversion entry date).
 * - Weighted average: exact only at organization scope (the pool is global per item). A location or
 *   warehouse split carries the projected quantity and a proportional value (qty x pool unit cost,
 *   rounded to a whole minor unit) marked allocated: true. A past-date WAC split cannot be proven
 *   (no per-location history), so quantity and value come back null with estimated: true.
 * - estimated: true whenever the quantity or value cannot be determined exactly; reconciliation
 *   must report "Not Verified", never "Passed". backdated: true when a past-date WAC read rests on
 *   backdated cost entries.
 */
export function createCostingValuationRead({ db }: { db: DB }) {
  return async function getCostingValuation(
    orgId: string,
    q: CostingValuationQuery
  ): Promise<CostingValuation | null> {
    const scope: CostingValuation["scope"] = q.locationId ? "location" : q.warehouseId ? "warehouse" : "organization"
    const asOfEnd = q.asOf ? `${q.asOf}T23:59:59.999Z` : null

    const items = rowsOf<RawRow>(await db.execute(sql`
      select i.id::text as id, i.inventory_valuation_method as method, o.default_currency as currency
      from items i join organizations o on o.id = i.org_id
      where i.org_id = ${orgId} and i.id = ${q.itemId}`))
    const item = items[0]
    if (!item) return null
    const method = item.method as CostingValuation["method"]
    const orgCurrency = item.currency as string

    const base = {
      itemId: q.itemId,
      method,
      scope,
      locationId: scope === "location" ? q.locationId! : null,
      warehouseId: scope === "warehouse" ? q.warehouseId! : null,
      asOf: q.asOf ?? null,
    }

    if (method === "fifo") {
      const scopeCond = q.locationId
        ? sql`and ii.location_id = ${q.locationId}`
        : q.warehouseId
          ? sql`and ii.warehouse_id = ${q.warehouseId}`
          : sql``
      const rows = asOfEnd
        ? rowsOf<RawRow>(await db.execute(sql`
            select coalesce(sum(l.received_qty - coalesce(a.q, 0)), 0)::text as qty,
                   coalesce(sum(l.received_value - coalesce(a.v, 0)), 0)::text as value,
                   max(l.currency) as currency
            from inventory_cost_layers l
            join inventory_items ii on ii.org_id = l.org_id and ii.id = l.inventory_item_id
            left join lateral (
              select sum(al.allocated_qty) as q, sum(al.allocated_value) as v
              from inventory_cost_allocations al
              left join stock_movement_lines ml on ml.org_id = al.org_id and ml.id = al.outgoing_movement_line_id
              left join stock_movements mm on mm.org_id = ml.org_id and mm.id = ml.movement_id
              left join inventory_cost_entries ce on ce.org_id = al.org_id and ce.id = al.conversion_entry_id
              where al.org_id = ${orgId} and al.cost_layer_id = l.id
                and coalesce(mm.posted_at, ce.effective_at) <= ${asOfEnd}::timestamptz
            ) a on true
            where l.org_id = ${orgId} and l.item_id = ${q.itemId} and l.received_at <= ${asOfEnd}::timestamptz ${scopeCond}`))
        : rowsOf<RawRow>(await db.execute(sql`
            select coalesce(sum(l.remaining_qty), 0)::text as qty,
                   coalesce(sum(l.remaining_value), 0)::text as value,
                   max(l.currency) as currency
            from inventory_cost_layers l
            join inventory_items ii on ii.org_id = l.org_id and ii.id = l.inventory_item_id
            where l.org_id = ${orgId} and l.item_id = ${q.itemId} ${scopeCond}`))
      const row = rows[0]!
      return {
        ...base,
        quantity: row.qty as string,
        valueMinor: row.value as string,
        currency: (row.currency as string | null) ?? orgCurrency,
        allocated: false,
        backdated: false,
        estimated: false,
      }
    }

    // Weighted average: the pool is global per item.
    const pools = rowsOf<RawRow>(await db.execute(sql`
      select p.on_hand_qty::text as qty, p.total_value::text as value, p.currency
      from inventory_cost_pools p
      where p.org_id = ${orgId} and p.item_id = ${q.itemId} and p.scope_warehouse_id is null`))
    const pool = pools[0]

    if (scope === "organization") {
      if (!asOfEnd) {
        return {
          ...base,
          quantity: pool ? (pool.qty as string) : "0",
          valueMinor: pool ? (pool.value as string) : "0",
          currency: (pool?.currency as string | null) ?? orgCurrency,
          allocated: false,
          backdated: false,
          estimated: false,
        }
      }
      const entries = rowsOf<RawRow>(await db.execute(sql`
        select e.qty_after::text as qty, e.value_after::text as value, e.is_backdated,
               exists(select 1 from inventory_cost_entries x where x.org_id = e.org_id and x.item_id = e.item_id and x.is_backdated) as any_backdated
        from inventory_cost_entries e
        where e.org_id = ${orgId} and e.item_id = ${q.itemId} and e.effective_at <= ${asOfEnd}::timestamptz
        order by e.seq desc limit 1`))
      const entry = entries[0]
      return {
        ...base,
        quantity: entry ? (entry.qty as string) : "0",
        valueMinor: entry ? (entry.value as string) : "0",
        currency: (pool?.currency as string | null) ?? orgCurrency,
        allocated: false,
        backdated: entry ? Boolean(entry.any_backdated) : false,
        estimated: false,
      }
    }

    // WAC at location or warehouse scope: a proportional split, never independently verifiable.
    if (asOfEnd) {
      return {
        ...base,
        quantity: null,
        valueMinor: null,
        currency: (pool?.currency as string | null) ?? orgCurrency,
        allocated: true,
        backdated: false,
        estimated: true,
      }
    }
    const scopeCond = q.locationId ? sql`and ii.location_id = ${q.locationId}` : sql`and ii.warehouse_id = ${q.warehouseId}`
    const stock = rowsOf<RawRow>(await db.execute(sql`
      select coalesce(sum(ii.on_hand_qty), 0)::text as qty
      from inventory_items ii
      where ii.org_id = ${orgId} and ii.item_id = ${q.itemId} ${scopeCond}`))
    const qty = stock[0]!.qty as string
    if (!pool || Number(qty) === 0 || Number(pool.qty) === 0) {
      return {
        ...base,
        quantity: qty,
        valueMinor: Number(qty) === 0 ? "0" : null,
        currency: (pool?.currency as string | null) ?? orgCurrency,
        allocated: true,
        backdated: false,
        estimated: Number(qty) !== 0,
      }
    }
    const allocated = rowsOf<RawRow>(await db.execute(sql`
      select round(${qty}::numeric * ${pool.value}::numeric / ${pool.qty}::numeric)::text as value`))
    return {
      ...base,
      quantity: qty,
      valueMinor: allocated[0]!.value as string,
      currency: pool.currency as string,
      allocated: true,
      backdated: false,
      estimated: false,
    }
  }
}
