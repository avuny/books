import { DataExchangeErrorCode as Err, type StockReconciliation } from "@avuny/contracts"
import type { ImportJob } from "@avuny/db"
import { fail, ok } from "@avuny/utils"
import { importKey } from "./data-exchange.permissions.js"
import { reconcileOpeningStock, type FileRow, type PostedTotals } from "./stock-reconciliation.js"
import type { DataExchangeRepository } from "./data-exchange.types.js"

const ENTITY = "item_opening_stock"
const PAGE = 200
/** Statuses after which rows were executed and still exist. EXPIRED jobs lost their staged rows, so there is nothing to compare. */
const RECONCILABLE = ["COMPLETED", "COMPLETED_WITH_ERRORS", "FAILED", "CANCELLED"]

type Visible = { ok: true; job: ImportJob } | { ok: false; code: Err }

interface Deps {
  repo: DataExchangeRepository
  can: (actorId: string, key: ReturnType<typeof importKey>, orgId: string) => Promise<boolean>
  loadVisible: (actorId: string, orgId: string, jobId: string) => Promise<Visible>
  /** Read only: what the books posted for these opening stock postings. Absent: the report is not available. */
  postedOpeningTotals?: (orgId: string, sourceIds: readonly string[]) => Promise<Map<string, PostedTotals>>
}

const failWith = (code: Err, msg?: string) => fail({ error: code, msg: msg ?? code })

/** Reconciliation report of a finished "opening stock for existing items" import. Reads only. */
export function createStockReconciliationMethods(d: Deps) {
  return {
    async getStockReconciliation(actorId: string, orgId: string, jobId: string) {
      const found = await d.loadVisible(actorId, orgId, jobId)
      if (!found.ok) return failWith(found.code)
      if (found.job.entity !== ENTITY) return failWith(Err.IMPORT_ENTITY_UNSUPPORTED)
      if (!(await d.can(actorId, importKey(ENTITY), orgId))) return failWith(Err.DATA_EXCHANGE_FORBIDDEN)
      if (!RECONCILABLE.includes(found.job.status) || !d.postedOpeningTotals) {
        return failWith(Err.IMPORT_INVALID_STATE)
      }
      const rows: FileRow[] = []
      let after = 0
      for (;;) {
        const page = await d.repo.listRowsAfter(orgId, jobId, after, PAGE)
        if (page.length === 0) break
        for (const r of page) {
          if (r.status !== "DONE" || !r.resultId) continue
          const input = (r.input ?? {}) as { quantity?: unknown; unitId?: unknown; unitCost?: unknown }
          rows.push({
            rowNo: r.rowNo,
            sourceId: r.resultId,
            quantity: String(input.quantity ?? ""),
            unitId: input.unitId === undefined || input.unitId === null || String(input.unitId).trim() === "" ? null : String(input.unitId).trim(),
            unitCost: String(input.unitCost ?? ""),
          })
        }
        after = page[page.length - 1]!.rowNo
      }
      const posted = await d.postedOpeningTotals(orgId, rows.map((r) => r.sourceId))
      const data: StockReconciliation = reconcileOpeningStock(rows, posted)
      return ok({ data })
    },
  }
}
