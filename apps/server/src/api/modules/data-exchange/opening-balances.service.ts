import { DataExchangeErrorCode as Err, OPENING_BALANCES_CONFIRMATION, type OpeningBalancesPreview } from "@avuny/contracts"
import type { ImportJob } from "@avuny/db"
import { fail, ok } from "@avuny/utils"
import { toImportJobDto } from "./data-exchange.mapper.js"
import { importKey } from "./data-exchange.permissions.js"
import type { DataExchangeRepository, DataExchangeServiceDeps, RowExecution } from "./data-exchange.types.js"

const ENTITY = "opening_balance"
const PAGE = 200

type Visible = { ok: true; job: ImportJob } | { ok: false; code: Err }

interface Deps {
  repo: DataExchangeRepository
  now: () => Date
  can: (actorId: string, key: ReturnType<typeof importKey>, orgId: string) => Promise<boolean>
  loadVisible: (actorId: string, orgId: string, jobId: string) => Promise<Visible>
  postOpeningBalances: DataExchangeServiceDeps["postOpeningBalances"]
}

const failWith = (code: Err, msg?: string) => fail({ error: code, msg: msg ?? code })

/** Debit and credit totals of the valid rows, and the balancing line the books will add. */
export function summarizeOpeningBalances(lines: { debit: string; credit: string }[]) {
  let debit = 0n
  let credit = 0n
  for (const l of lines) {
    debit += BigInt(l.debit || "0")
    credit += BigInt(l.credit || "0")
  }
  const diff = debit - credit
  return {
    totalDebit: debit,
    totalCredit: credit,
    equitySide: diff === 0n ? ("NONE" as const) : diff > 0n ? ("CREDIT" as const) : ("DEBIT" as const),
    equityAmount: diff < 0n ? -diff : diff,
  }
}

export function createOpeningBalanceMethods(d: Deps) {
  const { repo } = d

  const load = async (actorId: string, orgId: string, jobId: string) => {
    const found = await d.loadVisible(actorId, orgId, jobId)
    if (!found.ok) return found
    if (found.job.entity !== ENTITY) return { ok: false as const, code: Err.IMPORT_ENTITY_UNSUPPORTED }
    if (!(await d.can(actorId, importKey(ENTITY), orgId))) return { ok: false as const, code: Err.DATA_EXCHANGE_FORBIDDEN }
    if (!(await d.can(actorId, "create:accounting" as ReturnType<typeof importKey>, orgId))) {
      return { ok: false as const, code: Err.DATA_EXCHANGE_FORBIDDEN }
    }
    return found
  }

  const validRows = async (orgId: string, jobId: string) => {
    const lines: { rowId: string; accountId: string; debit: string; credit: string }[] = []
    let after = 0
    for (;;) {
      const page = await repo.listRowsAfter(orgId, jobId, after, PAGE)
      if (page.length === 0) break
      for (const r of page) {
        if (r.action === "REJECT") continue
        const input = (r.input ?? {}) as { accountId?: string; debit?: string; credit?: string }
        if (input.accountId) lines.push({ rowId: r.id, accountId: input.accountId, debit: input.debit ?? "0", credit: input.credit ?? "0" })
      }
      after = page[page.length - 1]!.rowNo
    }
    return lines
  }

  const blockersOf = (job: ImportJob, lineCount: number) => {
    const blockers: string[] = []
    if (job.status !== "READY") blockers.push("The file is not validated yet")
    if (job.validatedMappingVersion !== job.mappingVersion) blockers.push("The mapping changed, validate again")
    if (job.invalidRows > 0) blockers.push("Fix every invalid row first: opening balances post as a whole or not at all")
    if (lineCount === 0) blockers.push("There are no rows to post")
    return blockers
  }

  return {
    /** Totals and the balancing line, so the person sees what will be posted before confirming. */
    async getOpeningBalancesPreview(actorId: string, orgId: string, jobId: string) {
      const found = await load(actorId, orgId, jobId)
      if (!found.ok) return failWith(found.code)
      const lines = await validRows(orgId, jobId)
      const s = summarizeOpeningBalances(lines)
      const blockers = blockersOf(found.job, lines.length)
      const data: OpeningBalancesPreview = {
        rowCount: lines.length,
        totalDebit: s.totalDebit.toString(),
        totalCredit: s.totalCredit.toString(),
        equitySide: s.equitySide,
        equityAmount: s.equityAmount.toString(),
        confirmationPhrase: OPENING_BALANCES_CONFIRMATION,
        ready: blockers.length === 0,
        blockers,
      }
      return ok({ data })
    },

    /** Posts the whole file as one journal entry. All or nothing, and only after the typed phrase. */
    async postOpeningBalancesImport(actorId: string, orgId: string, jobId: string, body: { date: string; confirmation: string }) {
      const found = await load(actorId, orgId, jobId)
      if (!found.ok) return failWith(found.code)
      const job = found.job
      if (!d.postOpeningBalances) return failWith(Err.IMPORT_ENTITY_UNSUPPORTED)
      if (body.confirmation.trim() !== OPENING_BALANCES_CONFIRMATION) return failWith(Err.IMPORT_CONFIRMATION_REQUIRED)
      if (job.status !== "READY") return failWith(Err.IMPORT_INVALID_STATE)
      if (job.validatedMappingVersion !== job.mappingVersion) return failWith(Err.IMPORT_VALIDATION_STALE)
      if (job.invalidRows > 0) return failWith(Err.IMPORT_VALIDATION_STALE)
      const lines = await validRows(orgId, jobId)
      if (lines.length === 0) return failWith(Err.IMPORT_INVALID_STATE)

      const moved = await repo.transition(orgId, jobId, ["READY"], "PROCESSING", { startedAt: d.now(), lastAdvanceAt: d.now() })
      if (!moved.ok) return failWith(moved.reason === "locked" ? Err.IMPORT_LOCKED : Err.IMPORT_INVALID_STATE)

      let posted: Awaited<ReturnType<NonNullable<Deps["postOpeningBalances"]>>>
      try {
        posted = await d.postOpeningBalances(actorId, orgId, {
          date: body.date,
          description: "Opening balances (import)",
          lines: lines.map((l) => ({ accountId: l.accountId, debit: l.debit, credit: l.credit })),
        })
      } catch {
        posted = { success: false, error: "IMPORT_POST_REJECTED", msg: "Unexpected error" }
      }

      if (!posted.success) {
        const results: RowExecution[] = lines.map((l) => ({
          id: l.rowId,
          ok: false,
          action: "CREATE",
          resultEntity: ENTITY,
          issues: [{ field: null, code: posted.error, severity: "error", params: { message: posted.msg } }],
        }))
        await repo.saveExecution(orgId, jobId, results)
        await repo.transition(orgId, jobId, ["PROCESSING"], "FAILED", { finishedAt: d.now() })
        return failWith(Err.IMPORT_POST_REJECTED, posted.msg)
      }

      await repo.saveExecution(
        orgId,
        jobId,
        lines.map((l) => ({ id: l.rowId, ok: true, action: "CREATE" as const, resultEntity: "journal_entry", resultId: posted.data.id, issues: [] }))
      )
      const done = await repo.transition(orgId, jobId, ["PROCESSING"], "COMPLETED", { finishedAt: d.now() })
      const job2 = done.ok ? done.job : moved.job
      return ok({ data: { journalEntryId: posted.data.id, job: toImportJobDto(job2, d.now()) } })
    },
  }
}
