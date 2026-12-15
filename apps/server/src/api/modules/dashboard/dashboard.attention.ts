import { and, eq, inArray, lt, sql } from "drizzle-orm"
import {
  accountingPeriods,
  purchaseOrderLines,
  purchaseReceiptLines,
  vendorBillLines,
  purchaseOrders,
  purchaseReceipts,
  salesDeliveries,
  salesInvoices,
  vendorBills,
  type DB,
} from "@avuny/db"
import { PURCHASE_ORDER_OPEN_STATUSES } from "@avuny/contracts"
import { ok } from "@avuny/utils"
import type { PermissionKey, ProductModuleKey } from "@avuny/contracts"
import type { DashboardAging } from "./dashboard.aging.js"
import type { DashboardStock } from "./dashboard.stock.js"
import type { WidgetHandler } from "./dashboard.service.js"

/**
 * W11 rows. Receipts not yet billed is not built yet (it needs the billed quantity rule of the vendor
 * bill repository, see docs/modules/dashboard/PROGRESS.md Open gaps).
 */
export type AttentionKey =
  | "draft_sales_invoices"
  | "draft_vendor_bills"
  | "draft_purchase_receipts"
  | "draft_sales_deliveries"
  | "purchase_orders_to_receive"
  | "open_accounting_periods"
  | "overdue_receivables"
  | "overdue_payables"
  | "items_below_reorder"
  | "receipts_not_billed"

export interface AttentionRow {
  key: AttentionKey
  /** Documents, parties or items, depending on the row. */
  count: number
  /** Money rows only: minor units in the organization currency, other currencies are never added. */
  amount?: string
  currency?: string
}

export interface AttentionCaller {
  userId: string
  currency: string
}

export interface DashboardAttention {
  counts(
    orgId: string,
    keys: AttentionKey[],
    today: string,
    caller: AttentionCaller
  ): Promise<AttentionRow[]>
}

export const ATTENTION_RULES: Record<
  AttentionKey,
  { permission: PermissionKey; module: ProductModuleKey }
> = {
  draft_sales_invoices: { permission: "read:sales-invoice", module: "sales" },
  draft_sales_deliveries: { permission: "read:sales-delivery", module: "sales" },
  draft_vendor_bills: { permission: "read:vendor-bill", module: "purchasing" },
  draft_purchase_receipts: { permission: "read:purchase-receipt", module: "purchasing" },
  purchase_orders_to_receive: { permission: "read:purchase-order", module: "purchasing" },
  open_accounting_periods: { permission: "read:accounting", module: "accounting" },
  overdue_receivables: { permission: "read:sales-invoice", module: "sales" },
  overdue_payables: { permission: "read:vendor-bill", module: "purchasing" },
  // Composite: also needs read:purchase-receipt, see EXTRA_PERMISSIONS.
  receipts_not_billed: { permission: "read:vendor-bill", module: "purchasing" },
  // Composite: also needs read:stock-movement, see EXTRA_PERMISSIONS.
  items_below_reorder: { permission: "read:item", module: "inventory" },
}

/** Rows built from several sources need every one of these as well (composite rule, SPEC 4). */
export const EXTRA_PERMISSIONS: Partial<Record<AttentionKey, PermissionKey[]>> = {
  items_below_reorder: ["read:stock-movement"],
  receipts_not_billed: ["read:purchase-receipt"],
}

export function createDashboardAttention(
  db: DB,
  deps: { aging: DashboardAging; stock: DashboardStock }
): DashboardAttention {
  const n = (r: { c: number }[]) => Number(r[0]?.c ?? 0)
  const overdue = async (
    report: Awaited<ReturnType<DashboardAging["receivables"]>>,
    currency: string
  ): Promise<{ count: number; amount?: string; currency?: string }> => {
    if (!report) return { count: 0 }
    let total = 0n
    let parties = 0
    for (const r of report.rows) {
      if (r.currency !== currency) continue
      const late = BigInt(r.total) - BigInt(r.buckets.CURRENT)
      if (late > 0n) {
        parties += 1
        total += late
      }
    }
    return { count: parties, amount: total.toString(), currency }
  }
  const counters: Record<
    AttentionKey,
    (
      orgId: string,
      today: string,
      caller: AttentionCaller
    ) => Promise<number | { count: number; amount?: string; currency?: string }>
  > = {
    async draft_sales_invoices(orgId) {
      return n(
        await db
          .select({ c: sql<number>`count(*)::int` })
          .from(salesInvoices)
          .where(and(eq(salesInvoices.orgId, orgId), eq(salesInvoices.status, "DRAFT")))
      )
    },
    async draft_vendor_bills(orgId) {
      return n(
        await db
          .select({ c: sql<number>`count(*)::int` })
          .from(vendorBills)
          .where(and(eq(vendorBills.orgId, orgId), eq(vendorBills.status, "DRAFT")))
      )
    },
    async draft_purchase_receipts(orgId) {
      return n(
        await db
          .select({ c: sql<number>`count(*)::int` })
          .from(purchaseReceipts)
          .where(and(eq(purchaseReceipts.orgId, orgId), eq(purchaseReceipts.status, "DRAFT")))
      )
    },
    async draft_sales_deliveries(orgId) {
      return n(
        await db
          .select({ c: sql<number>`count(*)::int` })
          .from(salesDeliveries)
          .where(and(eq(salesDeliveries.orgId, orgId), eq(salesDeliveries.status, "DRAFT")))
      )
    },
    /** Orders in an open status with at least one line whose ordered quantity is not yet received or cancelled. */
    async purchase_orders_to_receive(orgId) {
      return n(
        await db
          .select({ c: sql<number>`count(distinct ${purchaseOrders.id})::int` })
          .from(purchaseOrders)
          .innerJoin(
            purchaseOrderLines,
            and(
              eq(purchaseOrderLines.orgId, purchaseOrders.orgId),
              eq(purchaseOrderLines.purchaseOrderId, purchaseOrders.id)
            )
          )
          .where(
            and(
              eq(purchaseOrders.orgId, orgId),
              inArray(purchaseOrders.status, [...PURCHASE_ORDER_OPEN_STATUSES]),
              sql`${purchaseOrderLines.orderedBaseQty} - ${purchaseOrderLines.cancelledBaseQty} - ${purchaseOrderLines.receivedBaseQty} > 0`
            )
          )
      )
    },
    async overdue_receivables(orgId, _today, caller) {
      return overdue(await deps.aging.receivables(caller.userId, orgId), caller.currency)
    },
    async overdue_payables(orgId, _today, caller) {
      return overdue(await deps.aging.payables(caller.userId, orgId), caller.currency)
    },
    /**
     * Posted receipts with at least one line whose accepted quantity is not fully billed by POSTED
     * vendor bills (the same rule as `unbilledBaseQty` in the vendor bill service). Counted from
     * documents, never from the ledger GRNI balance. The value of the unbilled part is not shown yet.
     */
    async receipts_not_billed(orgId) {
      const billed = db
        .select({
          lineId: vendorBillLines.purchaseReceiptLineId,
          qty: sql<string>`sum(${vendorBillLines.billedBaseQty})`.as("billed_qty"),
        })
        .from(vendorBillLines)
        .innerJoin(
          vendorBills,
          and(
            eq(vendorBills.orgId, vendorBillLines.orgId),
            eq(vendorBills.id, vendorBillLines.vendorBillId)
          )
        )
        .where(and(eq(vendorBillLines.orgId, orgId), eq(vendorBills.status, "POSTED")))
        .groupBy(vendorBillLines.purchaseReceiptLineId)
        .as("billed")
      return n(
        await db
          .select({ c: sql<number>`count(distinct ${purchaseReceipts.id})::int` })
          .from(purchaseReceipts)
          .innerJoin(
            purchaseReceiptLines,
            and(
              eq(purchaseReceiptLines.orgId, purchaseReceipts.orgId),
              eq(purchaseReceiptLines.purchaseReceiptId, purchaseReceipts.id)
            )
          )
          .leftJoin(billed, eq(billed.lineId, purchaseReceiptLines.id))
          .where(
            and(
              eq(purchaseReceipts.orgId, orgId),
              eq(purchaseReceipts.status, "POSTED"),
              sql`${purchaseReceiptLines.acceptedBaseQty} - coalesce(${billed.qty}, 0) > 0`
            )
          )
      )
    },
    async items_below_reorder(orgId) {
      return (await deps.stock.snapshot(orgId)).belowReorder
    },
    async open_accounting_periods(orgId, today) {
      return n(
        await db
          .select({ c: sql<number>`count(*)::int` })
          .from(accountingPeriods)
          .where(
            and(
              eq(accountingPeriods.orgId, orgId),
              eq(accountingPeriods.status, "OPEN"),
              lt(accountingPeriods.endDate, today)
            )
          )
      )
    },
  }
  return {
    async counts(orgId, keys, today, caller) {
      return Promise.all(
        keys.map(async (key): Promise<AttentionRow> => {
          const r = await counters[key](orgId, today, caller)
          return typeof r === "number" ? { key, count: r } : { key, ...r }
        })
      )
    },
  }
}

/**
 * Each row needs its own permission and its own enabled module. A row the caller may not see is not
 * queried and not listed. Rows with a zero count are dropped: the list is what needs attention.
 */
export function createAttentionHandlers(attention: DashboardAttention) {
  const attentionHandler: WidgetHandler = async (ctx) => {
    const keys = (Object.keys(ATTENTION_RULES) as AttentionKey[]).filter((k) => {
      const rule = ATTENTION_RULES[k]
      return (
        ctx.granted.includes(rule.permission) &&
        (EXTRA_PERMISSIONS[k] ?? []).every((p) => ctx.granted.includes(p)) &&
        ctx.modules?.[rule.module] === "enabled"
      )
    })
    if (keys.length === 0) return ok({ data: { rows: [] } })
    const rows = await attention.counts(ctx.orgId, keys, ctx.today, {
      userId: ctx.userId,
      currency: ctx.currency,
    })
    // #1224: the overdue rows' amounts are money. The widget stays visible to document readers,
    // but the amount (and its currency) is omitted for a caller without the financial grant — the
    // grant arrives in `granted` as an extra key of this widget's access list, never as access.
    // The count is not money and stays.
    const canSeeMoney = ctx.granted.includes("read_financial:accounting")
    const visible = rows
      .filter((r) => r.count > 0)
      .map((r): AttentionRow =>
        canSeeMoney ? r : { key: r.key, count: r.count }
      )
    return ok({ data: { rows: visible } })
  }
  return { attention: attentionHandler } satisfies Record<string, WidgetHandler>
}
