import { and, eq, inArray, lt, sql } from "drizzle-orm"
import {
  accountingPeriods,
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
import type { WidgetHandler } from "./dashboard.service.js"

/**
 * W11 rows. Phase 3c ships the rows that read one table each. Overdue receivables and payables,
 * receipts not yet billed and items below reorder follow once the aging and stock widgets are on dev
 * (they reuse those services, so building them earlier would copy that code).
 */
export type AttentionKey =
  | "draft_sales_invoices"
  | "draft_vendor_bills"
  | "draft_purchase_receipts"
  | "draft_sales_deliveries"
  | "open_purchase_orders"
  | "open_accounting_periods"

export interface AttentionRow {
  key: AttentionKey
  count: number
}

export interface DashboardAttention {
  counts(orgId: string, keys: AttentionKey[], today: string): Promise<AttentionRow[]>
}

export const ATTENTION_RULES: Record<
  AttentionKey,
  { permission: PermissionKey; module: ProductModuleKey }
> = {
  draft_sales_invoices: { permission: "read:sales-invoice", module: "sales" },
  draft_sales_deliveries: { permission: "read:sales-delivery", module: "sales" },
  draft_vendor_bills: { permission: "read:vendor-bill", module: "purchasing" },
  draft_purchase_receipts: { permission: "read:purchase-receipt", module: "purchasing" },
  open_purchase_orders: { permission: "read:purchase-order", module: "purchasing" },
  open_accounting_periods: { permission: "read:accounting", module: "accounting" },
}

export function createDashboardAttention(db: DB): DashboardAttention {
  const n = (r: { c: number }[]) => Number(r[0]?.c ?? 0)
  const counters: Record<
    AttentionKey,
    (orgId: string, today: string) => Promise<number>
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
    async open_purchase_orders(orgId) {
      return n(
        await db
          .select({ c: sql<number>`count(*)::int` })
          .from(purchaseOrders)
          .where(
            and(
              eq(purchaseOrders.orgId, orgId),
              inArray(purchaseOrders.status, [...PURCHASE_ORDER_OPEN_STATUSES])
            )
          )
      )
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
    async counts(orgId, keys, today) {
      return Promise.all(
        keys.map(async (key) => ({ key, count: await counters[key](orgId, today) }))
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
        ctx.modules?.[rule.module] === "enabled"
      )
    })
    if (keys.length === 0) return ok({ data: { rows: [] } })
    const rows = await attention.counts(ctx.orgId, keys, ctx.today)
    return ok({ data: { rows: rows.filter((r) => r.count > 0) } })
  }
  return { attention: attentionHandler } satisfies Record<string, WidgetHandler>
}
