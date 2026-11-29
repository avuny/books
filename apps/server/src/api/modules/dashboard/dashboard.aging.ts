import { ok } from "@avuny/utils"
import { DashboardErrorCode } from "@avuny/contracts"
import { fail } from "@avuny/utils"
import type { WidgetHandler } from "./dashboard.service.js"

const BUCKETS = ["CURRENT", "DAYS_1_30", "DAYS_31_60", "DAYS_61_90", "OVER_90"] as const

interface AgingRow {
  currency: string
  buckets: Record<(typeof BUCKETS)[number], string>
  total: string
}
interface Aging {
  asOf: string
  rows: readonly AgingRow[]
}

/**
 * What the receivables and payables widgets read: the existing AR and AP aging reports. Those
 * services check the caller's read permission themselves and answer null here when refused.
 * The reports are as of today and take no date range (SPEC 5.6).
 */
export interface DashboardAging {
  receivables(userId: string, orgId: string): Promise<Aging | null>
  payables(userId: string, orgId: string): Promise<Aging | null>
}

/** Sums the organization currency only. Rows in another currency are listed, never added (AC14). */
export function summarizeAging(rows: readonly AgingRow[], currency: string) {
  const mine = rows.filter((r) => r.currency === currency)
  const buckets = Object.fromEntries(
    BUCKETS.map((b) => [
      b,
      mine.reduce((a, r) => a + BigInt(r.buckets[b]), 0n).toString(),
    ])
  ) as Record<(typeof BUCKETS)[number], string>
  const total = mine.reduce((a, r) => a + BigInt(r.total), 0n)
  const overdue = total - BigInt(buckets.CURRENT)
  const others = rows.filter((r) => r.currency !== currency)
  return {
    buckets,
    total: total.toString(),
    /** Everything past its due date. */
    overdue: overdue.toString(),
    /** Parties with an open balance in the organization currency. */
    partyCount: mine.filter((r) => BigInt(r.total) !== 0n).length,
    otherCurrencies: [...new Set(others.map((r) => r.currency))].sort(),
    otherCurrencyRows: others.length,
  }
}

export function createAgingHandlers(aging: DashboardAging) {
  const make =
    (read: (u: string, o: string) => Promise<Aging | null>): WidgetHandler =>
    async (ctx) => {
      const report = await read(ctx.userId, ctx.orgId)
      if (!report)
        return fail({
          error: DashboardErrorCode.DASHBOARD_WIDGET_NOT_FOUND,
          msg: "Dashboard widget not found",
        })
      return ok({
        data: {
          currency: ctx.currency,
          /** As of today in the report, not the range picker. */
          asOf: report.asOf,
          ...summarizeAging(report.rows, ctx.currency),
        },
      })
    }
  return {
    receivables: make((u, o) => aging.receivables(u, o)),
    payables: make((u, o) => aging.payables(u, o)),
  } satisfies Record<string, WidgetHandler>
}

export function createDashboardAging(services: {
  salesInvoice: {
    arAging(
      actorId: string,
      orgId: string
    ): Promise<{ success: boolean; data?: Aging }>
  }
  vendorBill: {
    apAging(
      actorId: string,
      orgId: string
    ): Promise<{ success: boolean; data?: Aging }>
  }
}): DashboardAging {
  return {
    async receivables(u, o) {
      const r = await services.salesInvoice.arAging(u, o)
      return r.success && r.data ? r.data : null
    },
    async payables(u, o) {
      const r = await services.vendorBill.apAging(u, o)
      return r.success && r.data ? r.data : null
    },
  }
}
