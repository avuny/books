import { SYNC_RECONCILIATION_JOB_KEY } from "@avuny/contracts/sync"
import { runReconciliation } from "./sync.reconciliation.js"
import type { SyncRepository } from "./sync.types.js"

/**
 * Reconciliation job runner (Phase 3).
 *
 * The repo has no jobs module and no runner loop: `scheduled_jobs`
 * (migration 0049) is a generic table that an operator's scheduler
 * reads. Migration 0068 seeds the row for this job
 * (key `sync_reconciliation`, daily 03:00). This module is the
 * function the scheduler calls — one run per organization — plus
 * the shape a future jobs-module adapter should use.
 *
 * Wiring (operator step, not code): a Cloudflare Cron Trigger (or
 * any cron that can call the server) should, once a day, list the
 * organizations that have sync enabled and call
 * `runSyncReconciliationJob({ repository }, orgId)` for each, or
 * hit POST /sync/reconciliation/run per org with a service token.
 * The job is idempotent and read-only: a second run the same day
 * just writes a second run row; it never corrects data.
 *
 * A run that fails (thrown error) is recorded as a `failed` run
 * row by runReconciliation itself; this wrapper only rethrows so
 * the scheduler can alert on it.
 */
export async function runSyncReconciliationJob(
  deps: { repository: SyncRepository },
  orgId: string
): Promise<{ jobKey: string; orgId: string; runId: string; status: string }> {
  const result = await runReconciliation(deps.repository, orgId)
  return {
    jobKey: SYNC_RECONCILIATION_JOB_KEY,
    orgId,
    runId: result.runId,
    status: result.status,
  }
}
