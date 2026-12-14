import type { AccountingService } from "../accounting/accounting.types.js"
import type { DashboardAccounting } from "./dashboard.money.js"

/**
 * Adapts the accounting service to what the money widgets read. The dashboard service checks
 * `read:accounting` before any handler runs, because these service methods do not check it
 * themselves (the accounting routes do).
 */
export function createDashboardAccounting(
  accounting: Pick<
    AccountingService,
    "getProfitAndLoss" | "getTrialBalance" | "listMappings"
  >
): DashboardAccounting {
  return {
    async profitAndLoss(orgId, period) {
      const r = await accounting.getProfitAndLoss(orgId, period)
      return r.success ? r.data : null
    },
    async balancesAsOf(orgId, asOf) {
      const r = await accounting.getTrialBalance(orgId, {
        asOf,
        includeZero: false,
      })
      if (!r.success) return null
      return new Map(
        r.data.rows.map((row) => [
          row.accountId,
          BigInt(row.debit) - BigInt(row.credit),
        ])
      )
    },
    async mappings(orgId, keys) {
      const r = await accounting.listMappings(orgId)
      const out = new Map<string, { accountId: string; code: string; name: string }>()
      if (!r.success) return out
      for (const m of r.data.items)
        if (keys.includes(m.key))
          out.set(m.key, {
            accountId: m.accountId,
            code: m.accountCode,
            name: m.accountName,
          })
      return out
    },
  }
}
