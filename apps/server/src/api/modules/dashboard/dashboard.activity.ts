import { and, desc, eq, sql } from "drizzle-orm"
import {
  customerPayments,
  purchaseReceipts,
  salesDeliveries,
  salesInvoices,
  vendorBills,
  vendorPayments,
  type DB,
} from "@avuny/db"
import { ok } from "@avuny/utils"
import type { PermissionKey, ProductModuleKey } from "@avuny/contracts"
import type { WidgetHandler } from "./dashboard.service.js"

export type ActivityType =
  | "sales_invoice"
  | "vendor_bill"
  | "customer_payment"
  | "vendor_payment"
  | "purchase_receipt"
  | "sales_delivery"

export interface ActivityRow {
  type: ActivityType
  id: string
  number: string
  /** Document date, YYYY-MM-DD. */
  date: string
  /** Minor units as a string. Null for documents that carry no money (receipts, deliveries). */
  amount: string | null
  currency: string | null
  /** Only for sales invoices, from the same snapshot the invoice list returns under the same permission. */
  counterparty: string | null
  postedAt: string
}

/** What W14 reads. One query per allowed type, newest posted first. */
export interface DashboardActivity {
  recent(orgId: string, types: ActivityType[], limit: number): Promise<ActivityRow[]>
}

export const ACTIVITY_LIMIT = 10

/** Each row type needs its own read permission and its own enabled module (SPEC 4, W14). */
export const ACTIVITY_RULES: Record<
  ActivityType,
  { permission: PermissionKey; module: ProductModuleKey }
> = {
  sales_invoice: { permission: "read:sales-invoice", module: "sales" },
  customer_payment: { permission: "read:customer-payment", module: "sales" },
  sales_delivery: { permission: "read:sales-delivery", module: "sales" },
  vendor_bill: { permission: "read:vendor-bill", module: "purchasing" },
  vendor_payment: { permission: "read:vendor-payment", module: "purchasing" },
  purchase_receipt: { permission: "read:purchase-receipt", module: "purchasing" },
}

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v))

/** Only POSTED documents: drafts and reversed ones are not activity. */
export function createDashboardActivity(db: DB): DashboardActivity {
  const fetchers: Record<
    ActivityType,
    (orgId: string, limit: number) => Promise<ActivityRow[]>
  > = {
    async sales_invoice(orgId, limit) {
      const rows = await db
        .select({
          id: salesInvoices.id,
          // POSTED is written in the same statement as the number (#2145), and this query is POSTED-only,
          // so the coalesce states the invariant for the type rather than inventing a fallback value.
          number: sql<string>`coalesce(${salesInvoices.number}, '')`,
          date: salesInvoices.invoiceDate,
          amount: sql<string>`${salesInvoices.totalAmount}::text`,
          currency: salesInvoices.currency,
          name: salesInvoices.customerNameSnapshot,
          postedAt: salesInvoices.postedAt,
        })
        .from(salesInvoices)
        .where(and(eq(salesInvoices.orgId, orgId), eq(salesInvoices.status, "POSTED")))
        .orderBy(desc(salesInvoices.postedAt))
        .limit(limit)
      return rows.map((r) => ({
        type: "sales_invoice" as const,
        id: r.id,
        number: r.number,
        date: String(r.date),
        amount: r.amount,
        currency: r.currency,
        counterparty: r.name,
        postedAt: iso(r.postedAt),
      }))
    },
    async vendor_bill(orgId, limit) {
      const rows = await db
        .select({
          id: vendorBills.id,
          number: vendorBills.number,
          date: vendorBills.invoiceDate,
          amount: sql<string>`${vendorBills.totalAmount}::text`,
          currency: vendorBills.currency,
          postedAt: vendorBills.postedAt,
        })
        .from(vendorBills)
        .where(and(eq(vendorBills.orgId, orgId), eq(vendorBills.status, "POSTED")))
        .orderBy(desc(vendorBills.postedAt))
        .limit(limit)
      return rows.map((r) => ({
        type: "vendor_bill" as const,
        id: r.id,
        number: r.number,
        date: String(r.date),
        amount: r.amount,
        currency: r.currency,
        counterparty: null,
        postedAt: iso(r.postedAt),
      }))
    },
    async customer_payment(orgId, limit) {
      const rows = await db
        .select({
          id: customerPayments.id,
          number: customerPayments.number,
          date: customerPayments.paymentDate,
          amount: sql<string>`${customerPayments.amount}::text`,
          currency: customerPayments.currency,
          postedAt: customerPayments.postedAt,
        })
        .from(customerPayments)
        .where(and(eq(customerPayments.orgId, orgId), eq(customerPayments.status, "POSTED")))
        .orderBy(desc(customerPayments.postedAt))
        .limit(limit)
      return rows.map((r) => ({
        type: "customer_payment" as const,
        id: r.id,
        number: r.number,
        date: String(r.date),
        amount: r.amount,
        currency: r.currency,
        counterparty: null,
        postedAt: iso(r.postedAt),
      }))
    },
    async vendor_payment(orgId, limit) {
      const rows = await db
        .select({
          id: vendorPayments.id,
          number: vendorPayments.number,
          date: vendorPayments.paymentDate,
          amount: sql<string>`${vendorPayments.amount}::text`,
          currency: vendorPayments.currency,
          postedAt: vendorPayments.postedAt,
        })
        .from(vendorPayments)
        .where(and(eq(vendorPayments.orgId, orgId), eq(vendorPayments.status, "POSTED")))
        .orderBy(desc(vendorPayments.postedAt))
        .limit(limit)
      return rows.map((r) => ({
        type: "vendor_payment" as const,
        id: r.id,
        number: r.number,
        date: String(r.date),
        amount: r.amount,
        currency: r.currency,
        counterparty: null,
        postedAt: iso(r.postedAt),
      }))
    },
    async purchase_receipt(orgId, limit) {
      const rows = await db
        .select({
          id: purchaseReceipts.id,
          number: purchaseReceipts.number,
          date: purchaseReceipts.receiptDate,
          postedAt: purchaseReceipts.postedAt,
        })
        .from(purchaseReceipts)
        .where(and(eq(purchaseReceipts.orgId, orgId), eq(purchaseReceipts.status, "POSTED")))
        .orderBy(desc(purchaseReceipts.postedAt))
        .limit(limit)
      return rows.map((r) => ({
        type: "purchase_receipt" as const,
        id: r.id,
        number: r.number,
        date: String(r.date),
        amount: null,
        currency: null,
        counterparty: null,
        postedAt: iso(r.postedAt),
      }))
    },
    async sales_delivery(orgId, limit) {
      const rows = await db
        .select({
          id: salesDeliveries.id,
          number: salesDeliveries.number,
          date: salesDeliveries.deliveryDate,
          postedAt: salesDeliveries.postedAt,
        })
        .from(salesDeliveries)
        .where(and(eq(salesDeliveries.orgId, orgId), eq(salesDeliveries.status, "POSTED")))
        .orderBy(desc(salesDeliveries.postedAt))
        .limit(limit)
      return rows.map((r) => ({
        type: "sales_delivery" as const,
        id: r.id,
        number: r.number,
        date: String(r.date),
        amount: null,
        currency: null,
        counterparty: null,
        postedAt: iso(r.postedAt),
      }))
    },
  }
  return {
    async recent(orgId, types, limit) {
      const lists = await Promise.all(types.map((t) => fetchers[t](orgId, limit)))
      return lists
        .flat()
        .sort((a, b) => b.postedAt.localeCompare(a.postedAt))
        .slice(0, limit)
    },
  }
}

/**
 * Rows of a type appear only when the caller holds that type's read permission and its module is
 * enabled. Rows the caller may not see are never fetched, so nothing leaks through ordering or counts.
 */
export function createActivityHandlers(activity: DashboardActivity) {
  const recent_activity: WidgetHandler = async (ctx) => {
    const types = (Object.keys(ACTIVITY_RULES) as ActivityType[]).filter((t) => {
      const rule = ACTIVITY_RULES[t]
      return (
        ctx.granted.includes(rule.permission) &&
        ctx.modules?.[rule.module] === "enabled"
      )
    })
    if (types.length === 0) return ok({ data: { rows: [] } })
    const rows = await activity.recent(ctx.orgId, types, ACTIVITY_LIMIT)
    // #1224: the Amount column is money. The rows stay visible to document readers, but the
    // amounts are nulled for a caller without the financial grant — the grant arrives in
    // `granted` as an extra key of this widget's access list, never as access. Receipts and
    // deliveries already carry null amounts; the money rows join them.
    const canSeeMoney = ctx.granted.includes("read_financial:accounting")
    return ok({
      data: {
        rows: canSeeMoney
          ? rows
          : rows.map((r): ActivityRow => ({ ...r, amount: null, currency: null })),
      },
    })
  }
  return { recent_activity } satisfies Record<string, WidgetHandler>
}
