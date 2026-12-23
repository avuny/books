import { getInventoryCostingReports } from "./reports/deps.js"
import type { CostingCheckResult } from "./reports/reports.service.js"

/** Daily cron for the reconciliation invariants (R44). Runs at 03:47, after the data-exchange retention. */
export const COSTING_RECONCILIATION_CRON = "47 3 * * *"

const log = (event: string, data: Record<string, unknown>) => console.log(JSON.stringify({ event, ...data }))

type CheckAll = () => Promise<CostingCheckResult>

/**
 * The scheduled check body for P6-02: every organization with cost records, all invariants, read only.
 * Returns false for other crons so the Worker can chain handlers. A failing invariant is logged, never
 * written away: the run changes nothing in the database.
 *
 * Every run ends in exactly one stated state (#1640), and the log line always carries it with the
 * checked and remaining counts: all-checked (`.ok`, or `.failed` when invariants found failing
 * organizations), partial (`.partial`, checked and remaining both stated, never a bare checked count),
 * or failed with the reason (`.crashed`). Partial and failed also throw after logging, so the run
 * leaves a recorded result and the log pull sees an exception outcome instead of a silent ok. Before
 * the grouped queries, a throw from checkAll() left no log line at all, and a crashed run was
 * indistinguishable from one that never fired.
 */
export function createCostingScheduled(checkAll: CheckAll = () => getInventoryCostingReports().checkAllOrganizations()) {
  return async function scheduled(controller: { cron: string }): Promise<boolean> {
    if (controller.cron !== COSTING_RECONCILIATION_CRON) return false
    let out: CostingCheckResult
    try {
      out = await checkAll()
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err)
      log("inventory-costing.reconciliation.crashed", { state: "failed", checked: 0, remaining: null, reason })
      throw err
    }
    // `skipped` rides on every line (#1918): an organization that was out of scope is stated with its
    // reason, so a run never reads as "checked everything, found nothing" while quietly leaving some out.
    const counts = { state: out.state, checked: out.checked, remaining: out.remaining, skipped: out.skipped }
    const skippedUnavailable = out.skippedUnavailable ? { skippedUnavailable: out.skippedUnavailable } : {}
    if (out.state === "all-checked") {
      if (out.failing.length > 0) {
        log("inventory-costing.reconciliation.failed", { ...counts, ...skippedUnavailable, failing: out.failing })
      } else {
        log("inventory-costing.reconciliation.ok", { ...counts, ...skippedUnavailable })
      }
      return true
    }
    if (out.state === "partial") {
      log("inventory-costing.reconciliation.partial", {
        ...counts,
        ...skippedUnavailable,
        failing: out.failing,
        failedInvariants: out.failedInvariants,
        reason: out.reason,
      })
      throw new Error(
        `inventory-costing reconciliation partial: checked ${out.checked}, remaining ${out.remaining} (${out.reason ?? "invariant query failed"})`
      )
    }
    log("inventory-costing.reconciliation.crashed", {
      ...counts,
      ...skippedUnavailable,
      failing: out.failing,
      failedInvariants: out.failedInvariants,
      reason: out.reason,
    })
    throw new Error(`inventory-costing reconciliation failed: ${out.reason ?? "unknown reason"}`)
  }
}

export const inventoryCostingWorker = { scheduled: createCostingScheduled() }
