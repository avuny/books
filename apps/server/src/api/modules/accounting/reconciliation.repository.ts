import { and, desc, eq, sql } from "drizzle-orm"
import { reconciliationLines, reconciliationRuns } from "@avuny/db"
import type { ReconciliationCheck, ReconciliationRun, ReconciliationState } from "@avuny/contracts"
import type { db as Db } from "../../db.js"

/** Passed lines kept per run. Mismatch and not verified lines are always kept, so nothing to investigate is lost. */
export const MAX_PASSED_LINES = 500

export interface NewReconciliationLine {
  check: ReconciliationCheck
  state: ReconciliationState
  rowNo: number | null
  itemId: string | null
  warehouseId: string | null
  locationId: string | null
  expected: string | null
  posted: string | null
  reason: string | null
}

export interface NewReconciliationRun {
  orgId: string
  subjectType: string
  subjectId: string
  kind: string
  status: ReconciliationState
  checkedBy: string | null
  rowsChecked: number
  lines: readonly NewReconciliationLine[]
}

/**
 * Append only storage of reconciliation runs (accounting/reconciliation.ts). It writes ONLY the two reconciliation
 * tables: it never touches stock, cost layers or the journal.
 */
export function createReconciliationRepository(db: typeof Db) {
  const counts = (lines: readonly NewReconciliationLine[]) => ({
    passed: lines.filter((l) => l.state === "PASSED").length,
    mismatch: lines.filter((l) => l.state === "MISMATCH").length,
    notVerified: lines.filter((l) => l.state === "NOT_VERIFIED").length,
  })

  const toDto = (
    run: typeof reconciliationRuns.$inferSelect,
    lines: (typeof reconciliationLines.$inferSelect)[]
  ): ReconciliationRun => ({
    id: run.id,
    subjectType: run.subjectType as ReconciliationRun["subjectType"],
    subjectId: run.subjectId,
    kind: run.kind as ReconciliationRun["kind"],
    status: run.status,
    checkedAt: run.checkedAt.toISOString(),
    checkedBy: run.checkedBy,
    rowsChecked: run.rowsChecked,
    passedCount: run.passedCount,
    mismatchCount: run.mismatchCount,
    notVerifiedCount: run.notVerifiedCount,
    linesStored: lines.length,
    lines: lines.map((l) => ({
      id: l.id,
      check: l.check,
      state: l.state,
      rowNo: l.rowNo,
      itemId: l.itemId,
      warehouseId: l.warehouseId,
      locationId: l.locationId,
      expected: l.expected,
      posted: l.posted,
      reason: l.reason,
    })),
  })

  return {
    async insertRun(input: NewReconciliationRun): Promise<ReconciliationRun> {
      const c = counts(input.lines)
      // Everything that needs a look first, then passed lines up to the cap.
      const attention = input.lines.filter((l) => l.state !== "PASSED")
      const passed = input.lines.filter((l) => l.state === "PASSED").slice(0, MAX_PASSED_LINES)
      const stored = [...attention, ...passed]
      return db.transaction(async (tx) => {
        const [run] = await tx
          .insert(reconciliationRuns)
          .values({
            orgId: input.orgId,
            subjectType: input.subjectType,
            subjectId: input.subjectId,
            kind: input.kind,
            status: input.status,
            checkedBy: input.checkedBy,
            rowsChecked: input.rowsChecked,
            passedCount: c.passed,
            mismatchCount: c.mismatch,
            notVerifiedCount: c.notVerified,
          })
          .returning()
        const rows: (typeof reconciliationLines.$inferSelect)[] = []
        for (let i = 0; i < stored.length; i += 500) {
          const part = stored.slice(i, i + 500).map((l) => ({ orgId: input.orgId, runId: run!.id, ...l }))
          rows.push(...(await tx.insert(reconciliationLines).values(part).returning()))
        }
        return toDto(run!, rows)
      })
    },

    /** The newest run of a subject with its stored lines, or null when none was run. */
    async latestRun(orgId: string, subjectType: string, subjectId: string): Promise<ReconciliationRun | null> {
      const [run] = await db
        .select()
        .from(reconciliationRuns)
        .where(and(eq(reconciliationRuns.orgId, orgId), eq(reconciliationRuns.subjectType, subjectType), eq(reconciliationRuns.subjectId, subjectId)))
        .orderBy(desc(reconciliationRuns.checkedAt), desc(reconciliationRuns.id))
        .limit(1)
      if (!run) return null
      const lines = await db
        .select()
        .from(reconciliationLines)
        .where(and(eq(reconciliationLines.orgId, orgId), eq(reconciliationLines.runId, run.id)))
        .orderBy(sql`case ${reconciliationLines.state} when 'MISMATCH' then 0 when 'NOT_VERIFIED' then 1 else 2 end`, reconciliationLines.rowNo)
      return toDto(run, lines)
    },
  }
}

export type ReconciliationRepository = ReturnType<typeof createReconciliationRepository>
