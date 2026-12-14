import {
  DataExchangeErrorCode as Err,
  dataExchangeTranslationsEn,
  type StockOnHandQuery,
  type StockOnHandReport,
  type StockOnHandRow,
  type TrialBalanceQuery,
  type TrialBalanceResponse,
} from "@avuny/contracts"
import { fail, ok } from "@avuny/utils"
import { importKey } from "./data-exchange.permissions.js"
import type { DataExchangeServiceDeps } from "./data-exchange.types.js"

interface Deps {
  can: (actorId: string, key: ReturnType<typeof importKey>, orgId: string) => Promise<boolean>
  stockOnHand: DataExchangeServiceDeps["stockOnHand"]
  getTrialBalance: DataExchangeServiceDeps["getTrialBalance"]
  now?: () => Date
}

const failWith = (code: Err) => fail({ error: code, msg: dataExchangeTranslationsEn.errors[code] })

/**
 * The migration package reconciliation reports (interoperability.md section 5): stock on hand and
 * trial balance, the books side a cut-over is checked against. Read only; nothing posts.
 */
export function createStockOnHandMethods(d: Deps) {
  return {
    /**
     * Stock on hand per item per location. Same visibility rule as the stock reconciliation
     * report: the actor needs the opening stock import key (`import:item`).
     */
    async getStockOnHand(actorId: string, orgId: string, query: StockOnHandQuery) {
      if (!d.stockOnHand) return failWith(Err.IMPORT_ENTITY_UNSUPPORTED)
      if (!(await d.can(actorId, importKey("item_opening_stock"), orgId))) {
        return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      }
      const { rows, totalValueMinor } = await d.stockOnHand(orgId, query.warehouseId)
      const data: StockOnHandReport = {
        generatedAt: (d.now ?? (() => new Date()))().toISOString(),
        rows,
        totalValueMinor,
      }
      return ok({ data })
    },

    /**
     * Trial balance from posted journal entries, identical to the accounting
     * `/reports/trial-balance` read. Gated by the opening balances import key
     * (`import:accounting`), the entity this report reconciles.
     */
    async getTrialBalanceReport(actorId: string, orgId: string, query: TrialBalanceQuery) {
      if (!d.getTrialBalance) return failWith(Err.IMPORT_ENTITY_UNSUPPORTED)
      if (!(await d.can(actorId, importKey("opening_balance"), orgId))) {
        return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      }
      const result = await d.getTrialBalance(orgId, query)
      if (!result.success) return fail({ error: Err.DATA_EXCHANGE_FORBIDDEN, msg: result.msg })
      return ok({ data: result.data as TrialBalanceResponse })
    },
  }
}
