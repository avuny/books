import { getInventoryCostingReports } from "./reports/deps.js"

/** Daily cron for the reconciliation invariants (R44). Runs at 03:47, after the data-exchange retention. */
export const COSTING_RECONCILIATION_CRON = "47 3 * * *"

const log = (event: string, data: Record<string, unknown>) => console.log(JSON.stringify({ event, ...data }))

type CheckAll = () => Promise<{ checked: number; failing: { orgId: string; invariants: string[] }[] }>

/**
 * The scheduled check body for P6-02: every organization with cost records, all invariants, read only.
 * Returns false for other crons so the Worker can chain handlers. A failing invariant is logged, never
 * written away: the run changes nothing in the database.
 *
 * A crash is different from an invariant failure (#1640): it logs
 * `inventory-costing.reconciliation.crashed` with the error and then rethrows, so the run leaves a
 * recorded result and the log pull sees an exception outcome. Before this, a throw from checkAll()
 * left no log line at all, and a crashed run was indistinguishable from one that never fired.
 */
export function createCostingScheduled(checkAll: CheckAll = () => getInventoryCostingReports().checkAllOrganizations()) {
  return async function scheduled(controller: { cron: string }): Promise<boolean> {
    if (controller.cron !== COSTING_RECONCILIATION_CRON) return false
    let out: Awaited<ReturnType<CheckAll>>
    try {
      out = await checkAll()
    } catch (err) {
      log("inventory-costing.reconciliation.crashed", {
        error: err instanceof Error ? err.message : String(err),
      })
      throw err
    }
    if (out.failing.length > 0) {
      log("inventory-costing.reconciliation.failed", { checked: out.checked, failing: out.failing })
    } else {
      log("inventory-costing.reconciliation.ok", { checked: out.checked })
    }
    return true
  }
}

export const inventoryCostingWorker = { scheduled: createCostingScheduled() }
