import { sql } from "drizzle-orm"
import type { db as Db } from "../../db.js"
import type { StockOnHandRow } from "@avuny/contracts"

/**
 * Read only: the books' stock on hand, per item per location, for the migration package
 * reconciliation report (interoperability.md section 5). Quantities come from the inventory
 * projection (`inventory_items`), which the stock engine maintains; nothing here writes.
 *
 * FIFO: cost layers are per inventory item, that is per location, so the per-location value is
 * exact. Weighted average: the pool is organization wide (SPEC: no per-warehouse scope in v1), so
 * the per-location value is derived (quantity times the pool unit cost, rounded to a whole minor
 * unit) and only the unfiltered org total is exact. Layered items and pooled items never overlap
 * (invariant I1), so the org total (layers + pools) never double counts.
 */
/** `db.execute` returns `{ rows }` on the pg drivers and the bare array on others. */
const rowsOf = <T>(res: unknown): T[] =>
  (Array.isArray(res) ? res : ((res as { rows?: T[] }).rows ?? [])) as T[]

type RawRow = {
  item_id: string
  item_name: string | null
  sku: string | null
  method: StockOnHandRow["method"]
  warehouse_id: string
  location_id: string
  qty_on_hand: string
  unit_cost_minor: string | null
  value_minor: string
}

export function createStockOnHandReader(db: typeof Db) {
  return async function stockOnHand(
    orgId: string,
    warehouseId?: string
  ): Promise<{ rows: StockOnHandRow[]; totalValueMinor: string | null }> {
    const warehouseFilter = warehouseId ? sql`and ii.warehouse_id = ${warehouseId}` : sql``
    const rows = rowsOf<RawRow>(await db.execute(sql`
      select
        i.id::text as item_id,
        i.name as item_name,
        i.sku,
        i.inventory_valuation_method as method,
        ii.warehouse_id::text as warehouse_id,
        ii.location_id::text as location_id,
        ii.on_hand_qty::text as qty_on_hand,
        case
          when i.inventory_valuation_method = 'fifo' then
            case when coalesce(f.qty, 0) > 0 then round(f.value / f.qty, 6)::text end
          else
            case when coalesce(p.on_hand_qty, 0) > 0 then round(p.total_value / p.on_hand_qty, 6)::text end
        end as unit_cost_minor,
        case
          when i.inventory_valuation_method = 'fifo' then coalesce(f.value, 0)::text
          else coalesce(round(ii.on_hand_qty * p.total_value / nullif(p.on_hand_qty, 0)), 0)::text
        end as value_minor
      from inventory_items ii
      join items i on i.org_id = ii.org_id and i.id = ii.item_id
      left join lateral (
        select sum(l.remaining_qty) as qty, sum(l.remaining_value) as value
        from inventory_cost_layers l
        where l.org_id = ii.org_id and l.inventory_item_id = ii.id
      ) f on true
      left join inventory_cost_pools p
        on p.org_id = ii.org_id and p.item_id = ii.item_id and p.scope_warehouse_id is null
      where ii.org_id = ${orgId} and ii.on_hand_qty <> 0 ${warehouseFilter}
      order by i.name nulls last, i.id, ii.location_id
    `))

    // Exact only for the whole organization: pools cannot be split by warehouse.
    let totalValueMinor: string | null = null
    if (!warehouseId) {
      const totals = rowsOf<{ total: string }>(await db.execute(sql`
        select (
          (select coalesce(sum(l.remaining_value), 0) from inventory_cost_layers l where l.org_id = ${orgId})
          +
          (select coalesce(sum(p.total_value), 0) from inventory_cost_pools p where p.org_id = ${orgId} and p.scope_warehouse_id is null)
        )::text as total
      `))
      totalValueMinor = totals[0]!.total
    }

    return {
      rows: rows.map((row) => ({
        itemId: row.item_id,
        itemName: row.item_name,
        sku: row.sku,
        method: row.method,
        warehouseId: row.warehouse_id,
        locationId: row.location_id,
        qtyOnHand: row.qty_on_hand,
        unitCostMinor: row.unit_cost_minor,
        valueMinor: row.value_minor,
      })),
      totalValueMinor,
    }
  }
}
