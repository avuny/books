import { sql } from "drizzle-orm"
import type { DB } from "@avuny/db"
import type {
  AssemblyComponentUsageQuery,
  AssemblyComponentUsageRow,
  AssemblyOrdersSummaryQuery,
  AssemblyOrdersSummaryRow,
} from "@avuny/contracts"

/** `db.execute` returns `{ rows }` on the pg drivers and the bare array on others. */
const rowsOf = <T>(res: unknown): T[] =>
  (Array.isArray(res) ? res : ((res as { rows?: T[] }).rows ?? [])) as T[]

export type CostBreakdownHeader = {
  orderId: string
  number: string
  status: string
  currency: string | null
  materialCostMinor: string
  additionalCostMinor: string
  totalCostMinor: string
  outputBaseQty: string
}

export type CostBreakdownComponent = { itemId: string; itemName: string | null; baseQty: string; valueMinor: string }
export type CostBreakdownCost = {
  costTypeId: string
  costTypeName: string | null
  description: string | null
  amountMinor: string
}

/**
 * Read only SQL for the assembly reports (SPEC section 10 items 1 to 3). Every query is scoped to one
 * organization. Money is minor units as text and quantities are numeric as text, exactly as the order reads
 * return them.
 */
export function createAssemblyReportsRepository({ db }: { db: DB }) {
  const period = (from?: string, to?: string) =>
    sql`${from ? sql` and o.assembly_date >= ${from}` : sql``}${to ? sql` and o.assembly_date <= ${to}` : sql``}`

  return {
    /** R1. Counts and total cost per status and per warehouse for a date range. */
    async ordersSummary(orgId: string, q: AssemblyOrdersSummaryQuery): Promise<AssemblyOrdersSummaryRow[]> {
      const rows = rowsOf<{
        status: string
        warehouse_id: string
        warehouse_name: string | null
        orders: string
        total_cost: string
        currency: string | null
      }>(
        await db.execute(sql`
          select o.status::text as status, o.warehouse_id::text as warehouse_id, w.name as warehouse_name,
                 count(*)::text as orders, coalesce(sum(o.total_cost_minor), 0)::text as total_cost, max(o.currency) as currency
          from assembly_orders o
          left join warehouses w on w.org_id = o.org_id and w.id = o.warehouse_id
          where o.org_id = ${orgId}${period(q.from, q.to)}
          group by 1, 2, 3
          order by 1, 3 nulls last`)
      )
      return rows.map((r) => ({
        status: r.status as AssemblyOrdersSummaryRow["status"],
        warehouseId: r.warehouse_id,
        warehouseName: r.warehouse_name,
        orders: Number(r.orders),
        totalCostMinor: r.total_cost,
        currency: r.currency,
      }))
    },

    /** R2, header. One order with its stored totals and the produced base quantity. */
    async costBreakdownHeader(orgId: string, orderId: string): Promise<CostBreakdownHeader | null> {
      const rows = rowsOf<{
        order_id: string
        number: string
        status: string
        currency: string | null
        material_cost: string
        additional_cost: string
        total_cost: string
        output_base_qty: string
      }>(
        await db.execute(sql`
          select o.id::text as order_id, o.number, o.status::text as status, o.currency,
                 coalesce(o.material_cost_minor, 0)::text as material_cost,
                 coalesce(o.additional_cost_minor, 0)::text as additional_cost,
                 coalesce(o.total_cost_minor, 0)::text as total_cost,
                 coalesce((select sum(oo.base_qty) from assembly_order_outputs oo
                           where oo.org_id = o.org_id and oo.assembly_order_id = o.id), 0)::text as output_base_qty
          from assembly_orders o
          where o.org_id = ${orgId} and o.id = ${orderId}`)
      )
      const r = rows[0]
      if (!r) return null
      return {
        orderId: r.order_id,
        number: r.number,
        status: r.status,
        currency: r.currency,
        materialCostMinor: r.material_cost,
        additionalCostMinor: r.additional_cost,
        totalCostMinor: r.total_cost,
        outputBaseQty: r.output_base_qty,
      }
    },

    /** R2, materials. Per component line: what was consumed (posted) or planned (draft), and its value. */
    async costBreakdownComponents(orgId: string, orderId: string): Promise<CostBreakdownComponent[]> {
      const rows = rowsOf<{ item_id: string; item_name: string | null; base_qty: string; value_minor: string }>(
        await db.execute(sql`
          select c.item_id::text as item_id, i.name as item_name,
                 coalesce(sum(cons.base_qty), c.base_qty)::text as base_qty,
                 coalesce(sum(cons.value_minor), 0)::text as value_minor
          from assembly_order_components c
          join items i on i.org_id = c.org_id and i.id = c.item_id
          left join assembly_order_consumptions cons on cons.org_id = c.org_id and cons.component_id = c.id
          where c.org_id = ${orgId} and c.assembly_order_id = ${orderId}
          group by c.id, c.line_no, c.item_id, i.name, c.base_qty
          order by c.line_no`)
      )
      return rows.map((r) => ({ itemId: r.item_id, itemName: r.item_name, baseQty: r.base_qty, valueMinor: r.value_minor }))
    },

    /** R2, additional cost. Per cost line: the cost type, the description and the amount. */
    async costBreakdownCosts(orgId: string, orderId: string): Promise<CostBreakdownCost[]> {
      const rows = rowsOf<{ cost_type_id: string; cost_type_name: string | null; description: string | null; amount: string }>(
        await db.execute(sql`
          select cl.cost_type_id::text as cost_type_id, t.name as cost_type_name, cl.description, cl.amount_minor::text as amount
          from assembly_order_cost_lines cl
          left join assembly_cost_types t on t.org_id = cl.org_id and t.id = cl.cost_type_id
          where cl.org_id = ${orgId} and cl.assembly_order_id = ${orderId}
          order by cl.line_no`)
      )
      return rows.map((r) => ({
        costTypeId: r.cost_type_id,
        costTypeName: r.cost_type_name,
        description: r.description,
        amountMinor: r.amount,
      }))
    },

    /**
     * R3. Component usage per item for POSTED orders in the period: actual consumed quantity against what the
     * BOM scaling planned. A reversed order is left out: its consumption was undone, so it is not usage.
     */
    async componentUsage(
      orgId: string,
      q: AssemblyComponentUsageQuery
    ): Promise<{ rows: AssemblyComponentUsageRow[]; total: number }> {
      const itemFilter = q.itemId ? sql` and c.item_id = ${q.itemId}` : sql``
      const itemFilterCons = q.itemId ? sql` and cons.item_id = ${q.itemId}` : sql``
      const rows = rowsOf<{
        item_id: string
        item_name: string | null
        actual: string
        planned: string | null
        variance: string | null
        orders: string
        without_plan: string
        total: string
      }>(
        await db.execute(sql`
          with actual as (
            select cons.item_id, sum(cons.base_qty) as qty, count(distinct cons.assembly_order_id) as orders
            from assembly_order_consumptions cons
            join assembly_orders o on o.org_id = cons.org_id and o.id = cons.assembly_order_id
            where cons.org_id = ${orgId} and o.status = 'POSTED'${period(q.from, q.to)}${itemFilterCons}
            group by 1
          ), planned as (
            select c.item_id, sum(c.planned_base_qty) as qty,
                   count(distinct c.assembly_order_id) filter (where c.planned_base_qty is null) as without_plan
            from assembly_order_components c
            join assembly_orders o on o.org_id = c.org_id and o.id = c.assembly_order_id
            where c.org_id = ${orgId} and o.status = 'POSTED'${period(q.from, q.to)}${itemFilter}
            group by 1
          ), merged as (
            select coalesce(a.item_id, p.item_id) as item_id, coalesce(a.qty, 0) as actual_qty, p.qty as planned_qty,
                   coalesce(a.orders, 0) as orders, coalesce(p.without_plan, 0) as without_plan
            from actual a
            full join planned p on p.item_id = a.item_id
          )
          select m.item_id::text as item_id, i.name as item_name, m.actual_qty::text as actual,
                 m.planned_qty::text as planned,
                 case when m.planned_qty is null then null else (m.actual_qty - m.planned_qty)::text end as variance,
                 m.orders::text as orders, m.without_plan::text as without_plan, count(*) over ()::text as total
          from merged m
          left join items i on i.org_id = ${orgId} and i.id = m.item_id
          order by i.name nulls last, m.item_id
          limit ${q.limit} offset ${q.offset}`)
      )
      return {
        rows: rows.map((r) => ({
          itemId: r.item_id,
          itemName: r.item_name,
          actualBaseQty: r.actual,
          plannedBaseQty: r.planned,
          varianceBaseQty: r.variance,
          orders: Number(r.orders),
          ordersWithoutPlan: Number(r.without_plan),
        })),
        total: rows.length === 0 ? 0 : Number(rows[0]!.total),
      }
    },
  }
}

export type AssemblyReportsRepository = ReturnType<typeof createAssemblyReportsRepository>
