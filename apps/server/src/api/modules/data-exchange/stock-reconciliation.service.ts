import { enrichRun } from "./reconciliation-names.js"
import { DataExchangeErrorCode as Err, RECONCILIATION_MAX_ROWS, type ImportReconciliationResponse, type ReconciliationRun, type StockReconciliation } from "@avuny/contracts"
import type { ImportJob } from "@avuny/db"
import { fail, ok } from "@avuny/utils"
import { importKey } from "./data-exchange.permissions.js"
import { reconcileOpeningStock, type FileRow, type PostedTotals } from "./stock-reconciliation.js"
import type { DataExchangeRepository } from "./data-exchange.types.js"
import { summarize, verifyOpeningStock, type PostedOpening, type VerifyRow } from "./opening-stock-verify.js"
import type { NewReconciliationRun } from "../accounting/reconciliation.repository.js"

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
  /** Read only: stock lines and journal entries of these postings, for the persisted verification. */
  postedOpening?: (orgId: string, sourceIds: readonly string[]) => Promise<Map<string, PostedOpening>>
  /** Minor unit exponent of the organization currency, so the file's major-unit values are compared in the same
   * units the posting wrote (#2094). Defaults to 2. */
  currencyExponent?: (orgId: string) => Promise<number>
  /** Read only display names for the lines of a run. */
  names?: import("./reconciliation-names.js").NameReader
  /** Append only storage of reconciliation runs. Absent: verification is not available. */
  reconciliation?: {
    insertRun: (run: NewReconciliationRun) => Promise<ReconciliationRun>
    latestRun: (orgId: string, subjectType: string, subjectId: string) => Promise<ReconciliationRun | null>
  }
}

const failWith = (code: Err, msg?: string) => fail({ error: code, msg: msg ?? code })

/** Reconciliation report of a finished "opening stock for existing items" import. Reads only. */
export function createStockReconciliationMethods(d: Deps) {
  /** Loads and checks the job. */
  const openJob = async (actorId: string, orgId: string, jobId: string): Promise<{ fail: ReturnType<typeof failWith>; job?: undefined } | { fail?: undefined; job: ImportJob }> => {
    const found = await d.loadVisible(actorId, orgId, jobId)
    if (!found.ok) return { fail: failWith(found.code) }
    if (found.job.entity !== ENTITY) return { fail: failWith(Err.IMPORT_ENTITY_UNSUPPORTED) }
    if (!(await d.can(actorId, importKey(ENTITY), orgId))) return { fail: failWith(Err.DATA_EXCHANGE_FORBIDDEN) }
    return { job: found.job }
  }

  return {
    /**
     * Runs the verification (stock quantity, stock value, journal entry, per item and warehouse) and stores the
     * result as a new run for auditing. Writes only reconciliation rows. Never changes, reverses or deletes a
     * posting: a difference is stored as a MISMATCH line to investigate.
     */
    async verifyImportReconciliation(actorId: string, orgId: string, jobId: string) {
      const opened = await openJob(actorId, orgId, jobId)
      if (opened.fail) return opened.fail
      const job = opened.job!
      if (!RECONCILABLE.includes(job.status) || !d.postedOpening || !d.reconciliation) return failWith(Err.IMPORT_INVALID_STATE)
      if (job.createdCount > RECONCILIATION_MAX_ROWS) {
        // Too big for one request on the free plan: say so in a stored run instead of a partial or silent check.
        const run = await d.reconciliation.insertRun({
          orgId,
          subjectType: "import_job",
          subjectId: jobId,
          kind: "opening_stock",
          status: "NOT_VERIFIED",
          checkedBy: actorId,
          rowsChecked: 0,
          lines: [
            { check: "QUANTITY", state: "NOT_VERIFIED", rowNo: null, itemId: null, warehouseId: null, locationId: null, expected: String(job.createdCount), posted: null, reason: "ROWS_OVER_LIMIT" },
          ],
        })
        return ok({ data: { run: (await enrichRun(d.names, orgId, run)) ?? run } satisfies ImportReconciliationResponse })
      }
      const rows: VerifyRow[] = []
      let after = 0
      for (;;) {
        const page = await d.repo.listRowsAfter(orgId, jobId, after, PAGE)
        if (page.length === 0) break
        for (const r of page) {
          if (r.status !== "DONE" || !r.resultId) continue
          const input = (r.input ?? {}) as { itemId?: unknown; locationId?: unknown; quantity?: unknown; unitId?: unknown; unitCost?: unknown }
          const text = (v: unknown) => (v === undefined || v === null || String(v).trim() === "" ? null : String(v).trim())
          rows.push({
            rowNo: r.rowNo,
            sourceId: r.resultId,
            itemId: text(input.itemId),
            locationId: text(input.locationId),
            quantity: String(input.quantity ?? ""),
            unitId: text(input.unitId),
            unitCost: String(input.unitCost ?? ""),
          })
        }
        after = page[page.length - 1]!.rowNo
      }
      const posted = await d.postedOpening(orgId, rows.map((r) => r.sourceId))
      const currencyExponent = (await d.currencyExponent?.(orgId)) ?? 2
      const lines = verifyOpeningStock(rows, posted, currencyExponent)
      const run = await d.reconciliation.insertRun({
        orgId,
        subjectType: "import_job",
        subjectId: jobId,
        kind: "opening_stock",
        status: summarize(lines).status,
        checkedBy: actorId,
        rowsChecked: rows.length,
        lines,
      })
      return ok({ data: { run: (await enrichRun(d.names, orgId, run)) ?? run } satisfies ImportReconciliationResponse })
    },

    /** The newest stored run of the job, or null when none was run. */
    async getImportReconciliation(actorId: string, orgId: string, jobId: string) {
      const opened = await openJob(actorId, orgId, jobId)
      if (opened.fail) return opened.fail
      if (!d.reconciliation) return failWith(Err.IMPORT_INVALID_STATE)
      const run = await enrichRun(d.names, orgId, await d.reconciliation.latestRun(orgId, "import_job", jobId))
      return ok({ data: { run } satisfies ImportReconciliationResponse })
    },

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
      const currencyExponent = (await d.currencyExponent?.(orgId)) ?? 2
      const data: StockReconciliation = reconcileOpeningStock(rows, posted, currencyExponent)
      return ok({ data })
    },
  }
}
