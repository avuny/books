import type { ImportJobDto, ReconciliationRun } from "@avuny/contracts"

export type JobWarning = NonNullable<ImportJobDto["warnings"]>[number]

/**
 * Job warnings from the latest stored reconciliation run. Pure. A mismatch is a warning, not an error: the job
 * result stands and nothing is reversed or deleted. No run means no warning (it was never checked).
 */
export function reconciliationJobWarnings(run: ReconciliationRun | null): JobWarning[] {
  if (!run) return []
  const params = { runId: run.id, checkedAt: run.checkedAt, mismatch: run.mismatchCount, notVerified: run.notVerifiedCount }
  if (run.status === "MISMATCH") return [{ code: "RECONCILIATION_MISMATCH", severity: "warning", params }]
  if (run.status === "NOT_VERIFIED") return [{ code: "RECONCILIATION_NOT_VERIFIED", severity: "info", params }]
  return []
}
