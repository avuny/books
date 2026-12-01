import type { ReconciliationRun } from "@avuny/contracts"

type Line = ReconciliationRun["lines"][number]

const ORDER: Record<string, number> = { MISMATCH: 0, NOT_VERIFIED: 1, PASSED: 2 }

/** Lines for the table: problems first, then by row, then by check. Pure. Never hides a mismatch. */
export function sortReconciliationLines(lines: readonly Line[]): Line[] {
  return [...lines].sort(
    (a, b) => (ORDER[a.state] ?? 9) - (ORDER[b.state] ?? 9) || (a.rowNo ?? 0) - (b.rowNo ?? 0) || a.check.localeCompare(b.check)
  )
}

/** True when passed lines were left out of storage (the counts are larger than the stored lines). */
export function hasTruncatedPassedLines(run: ReconciliationRun): boolean {
  return run.passedCount + run.mismatchCount + run.notVerifiedCount > run.linesStored
}

/** Short form of an id for a table cell. The full id stays in the title attribute. */
export const shortId = (id: string | null): string => (id ? id.slice(0, 8) : "")
