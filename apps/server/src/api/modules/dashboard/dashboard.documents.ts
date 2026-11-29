import { and, between, eq, sql } from "drizzle-orm"
import {
  salesCreditNotes,
  salesInvoices,
  vendorBills,
  type DB,
} from "@avuny/db"
import { ok } from "@avuny/utils"
import { changeBp, type Period } from "./dashboard.range.js"
import type { WidgetContext, WidgetHandler } from "./dashboard.service.js"

/** Posted document totals ex tax, in the organization currency only. Other currencies are counted, never added. */
export interface PeriodTotal {
  amount: bigint
  otherCurrencyCount: number
}

/** What the sales and purchases widgets read. Documents, not the ledger, so no `read:accounting` is needed. */
export interface DashboardDocuments {
  postedInvoices(orgId: string, p: Period, currency: string): Promise<PeriodTotal>
  postedCreditNotes(orgId: string, p: Period, currency: string): Promise<PeriodTotal>
  postedVendorBills(orgId: string, p: Period, currency: string): Promise<PeriodTotal>
}

const total = (r: { amount: string | null; other: number | null } | undefined): PeriodTotal => ({
  amount: BigInt(r?.amount ?? "0"),
  otherCurrencyCount: Number(r?.other ?? 0),
})

/** Only POSTED documents count: DRAFT never, REVERSED never (a reversed invoice is out, so it nets to zero). */
export function createDashboardDocuments(db: DB): DashboardDocuments {
  return {
    async postedInvoices(orgId, p, cur) {
      const [r] = await db
        .select({
          amount: sql<string>`coalesce(sum(${salesInvoices.subtotalAmount}) filter (where ${salesInvoices.currency} = ${cur}), 0)::text`,
          other: sql<number>`count(*) filter (where ${salesInvoices.currency} <> ${cur})::int`,
        })
        .from(salesInvoices)
        .where(
          and(
            eq(salesInvoices.orgId, orgId),
            eq(salesInvoices.status, "POSTED"),
            between(salesInvoices.invoiceDate, p.from, p.to)
          )
        )
      return total(r)
    },
    async postedCreditNotes(orgId, p, cur) {
      const [r] = await db
        .select({
          amount: sql<string>`coalesce(sum(${salesCreditNotes.netAmount}) filter (where ${salesCreditNotes.currency} = ${cur}), 0)::text`,
          other: sql<number>`count(*) filter (where ${salesCreditNotes.currency} <> ${cur})::int`,
        })
        .from(salesCreditNotes)
        .where(
          and(
            eq(salesCreditNotes.orgId, orgId),
            eq(salesCreditNotes.status, "POSTED"),
            between(salesCreditNotes.creditDate, p.from, p.to)
          )
        )
      return total(r)
    },
    async postedVendorBills(orgId, p, cur) {
      const [r] = await db
        .select({
          amount: sql<string>`coalesce(sum(${vendorBills.subtotalAmount}) filter (where ${vendorBills.currency} = ${cur}), 0)::text`,
          other: sql<number>`count(*) filter (where ${vendorBills.currency} <> ${cur})::int`,
        })
        .from(vendorBills)
        .where(
          and(
            eq(vendorBills.orgId, orgId),
            eq(vendorBills.status, "POSTED"),
            between(vendorBills.invoiceDate, p.from, p.to)
          )
        )
      return total(r)
    },
  }
}

const compared = (current: bigint, previous: bigint | null) => ({
  value: current.toString(),
  previous: previous === null ? null : previous.toString(),
  changeBp: previous === null ? null : changeBp(current, previous),
})

export function createDocumentHandlers(docs: DashboardDocuments) {
  const head = (ctx: WidgetContext) => ({
    currency: ctx.currency,
    from: ctx.period.from,
    to: ctx.period.to,
  })

  const sales: WidgetHandler = async (ctx) => {
    // W5 net of credit notes needs both permissions. Without the credit note one: gross, and it says so.
    const net = ctx.granted.includes("read:sales-credit-note")
    const at = async (p: Period) => {
      const [inv, cn] = await Promise.all([
        docs.postedInvoices(ctx.orgId, p, ctx.currency),
        net
          ? docs.postedCreditNotes(ctx.orgId, p, ctx.currency)
          : Promise.resolve({ amount: 0n, otherCurrencyCount: 0 }),
      ])
      return {
        amount: inv.amount - cn.amount,
        other: inv.otherCurrencyCount + cn.otherCurrencyCount,
      }
    }
    const [cur, prev] = await Promise.all([
      at(ctx.period),
      ctx.previous ? at(ctx.previous) : Promise.resolve(null),
    ])
    return ok({
      data: {
        ...head(ctx),
        ...compared(cur.amount, prev ? prev.amount : null),
        /** "net" is after posted credit notes; "gross" means the caller cannot read credit notes. */
        basis: net ? "net" : "gross",
        otherCurrencyCount: cur.other,
      },
    })
  }

  const purchases: WidgetHandler = async (ctx) => {
    const [cur, prev] = await Promise.all([
      docs.postedVendorBills(ctx.orgId, ctx.period, ctx.currency),
      ctx.previous
        ? docs.postedVendorBills(ctx.orgId, ctx.previous, ctx.currency)
        : Promise.resolve(null),
    ])
    return ok({
      data: {
        ...head(ctx),
        ...compared(cur.amount, prev ? prev.amount : null),
        otherCurrencyCount: cur.otherCurrencyCount,
      },
    })
  }

  return { sales, purchases } satisfies Record<string, WidgetHandler>
}
