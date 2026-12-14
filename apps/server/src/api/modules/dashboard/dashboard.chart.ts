import { and, between, eq, sql } from "drizzle-orm"
import { salesInvoices, vendorBills, type DB } from "@avuny/db"
import { fail, ok } from "@avuny/utils"
import { DashboardErrorCode } from "@avuny/contracts"
import type { Period } from "./dashboard.range.js"
import type { DashboardAccounting } from "./dashboard.money.js"
import type { WidgetHandler } from "./dashboard.service.js"

export const CHART_MAX_MONTHS = 12

export interface MonthBucket {
  /** YYYY-MM */
  month: string
  from: string
  to: string
}

const iso = (d: Date) => d.toISOString().slice(0, 10)

/**
 * Calendar months of the period, each clipped to the period, newest CHART_MAX_MONTHS only. A custom
 * range of 24 months therefore shows its last 12 (the response says `truncated`).
 */
export function monthBuckets(p: Period): { buckets: MonthBucket[]; truncated: boolean } {
  const all: MonthBucket[] = []
  const end = new Date(`${p.to}T00:00:00Z`)
  let y = Number(p.from.slice(0, 4))
  let m = Number(p.from.slice(5, 7)) - 1
  while (Date.UTC(y, m, 1) <= end.getTime()) {
    const first = iso(new Date(Date.UTC(y, m, 1)))
    const last = iso(new Date(Date.UTC(y, m + 1, 0)))
    all.push({
      month: first.slice(0, 7),
      from: first < p.from ? p.from : first,
      to: last > p.to ? p.to : last,
    })
    m += 1
    if (m > 11) {
      m = 0
      y += 1
    }
  }
  return {
    buckets: all.slice(-CHART_MAX_MONTHS),
    truncated: all.length > CHART_MAX_MONTHS,
  }
}

export interface MonthlyTotals {
  /** month (YYYY-MM) to minor units, organization currency only. */
  byMonth: Map<string, bigint>
  otherCurrencyCount: number
}

/** What W7 reads from documents, set based (one grouped query per series). */
export interface DashboardChartDocuments {
  invoicesByMonth(orgId: string, p: Period, currency: string): Promise<MonthlyTotals>
  billsByMonth(orgId: string, p: Period, currency: string): Promise<MonthlyTotals>
}

export function createDashboardChartDocuments(db: DB): DashboardChartDocuments {
  return {
    async invoicesByMonth(orgId, p, cur) {
      const month = sql<string>`to_char(${salesInvoices.invoiceDate}, 'YYYY-MM')`
      const rows = await db
        .select({
          month,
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
        .groupBy(month)
      return fold(rows)
    },
    async billsByMonth(orgId, p, cur) {
      const month = sql<string>`to_char(${vendorBills.invoiceDate}, 'YYYY-MM')`
      const rows = await db
        .select({
          month,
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
        .groupBy(month)
      return fold(rows)
    },
  }
}

const fold = (
  rows: { month: string; amount: string | null; other: number | null }[]
): MonthlyTotals => ({
  byMonth: new Map(rows.map((r) => [r.month, BigInt(r.amount ?? "0")])),
  otherCurrencyCount: rows.reduce((s, r) => s + Number(r.other ?? 0), 0),
})

interface Series {
  key: "income" | "expenses" | "sales" | "purchases"
  /** `ledger` comes from the books, `documents` from posted documents (ex tax). */
  basis: "ledger" | "documents"
  points: { month: string; value: string }[]
  otherCurrencyCount: number
}

/**
 * W7. Series follow the caller's permissions (SPEC 4 and 5.3): with `read:accounting` the ledger
 * pair (income, expenses); otherwise the document pair the caller may read (sales, purchases).
 * The two bases are never mixed in one response. If nothing is allowed the widget is omitted by the
 * service before this runs. A part whose module is off is left out.
 */
export function createChartHandlers(deps: {
  accounting: DashboardAccounting
  documents: DashboardChartDocuments
}) {
  const main_chart: WidgetHandler = async (ctx) => {
    const { buckets, truncated } = monthBuckets(ctx.period)
    const on = (k: "accounting" | "sales" | "purchasing") =>
      ctx.modules?.[k] === "enabled"
    const series: Series[] = []

    if (ctx.granted.includes("read:accounting") && on("accounting")) {
      const pls = await Promise.all(
        buckets.map((b) => deps.accounting.profitAndLoss(ctx.orgId, b))
      )
      if (pls.some((p) => p === null)) {
        return fail({
          error: DashboardErrorCode.DASHBOARD_WIDGET_NOT_FOUND,
          msg: "Dashboard widget not found",
        })
      }
      series.push(
        {
          key: "income",
          basis: "ledger",
          points: buckets.map((b, i) => ({
            month: b.month,
            value: pls[i]!.netRevenue,
          })),
          otherCurrencyCount: 0,
        },
        {
          key: "expenses",
          basis: "ledger",
          points: buckets.map((b, i) => ({
            month: b.month,
            value: (
              BigInt(pls[i]!.totalCostOfGoodsSold) +
              BigInt(pls[i]!.totalOperatingExpenses)
            ).toString(),
          })),
          otherCurrencyCount: 0,
        }
      )
    } else {
      const doc = async (
        key: "sales" | "purchases",
        run: () => Promise<MonthlyTotals>
      ) => {
        const t = await run()
        series.push({
          key,
          basis: "documents",
          points: buckets.map((b) => ({
            month: b.month,
            value: (t.byMonth.get(b.month) ?? 0n).toString(),
          })),
          otherCurrencyCount: t.otherCurrencyCount,
        })
      }
      const span = { from: buckets[0]!.from, to: buckets[buckets.length - 1]!.to }
      if (ctx.granted.includes("read:sales-invoice") && on("sales"))
        await doc("sales", () =>
          deps.documents.invoicesByMonth(ctx.orgId, span, ctx.currency)
        )
      if (ctx.granted.includes("read:vendor-bill") && on("purchasing"))
        await doc("purchases", () =>
          deps.documents.billsByMonth(ctx.orgId, span, ctx.currency)
        )
    }

    return ok({ data: { currency: ctx.currency, series, truncated } })
  }
  return { main_chart } satisfies Record<string, WidgetHandler>
}
