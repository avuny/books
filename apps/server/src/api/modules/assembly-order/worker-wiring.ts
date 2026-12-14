import { getAssemblyReconciliation } from "./reports/deps.js"

/** Daily cron for the assembly reconciliation invariants (SPEC section 10, AC15). 04:13, after the costing check at 03:47. */
export const ASSEMBLY_RECONCILIATION_CRON = "13 4 * * *"

const log = (event: string, data: Record<string, unknown>) => console.log(JSON.stringify({ event, ...data }))

type CheckAll = () => Promise<{ checked: number; failing: { orgId: string; invariants: string[] }[] }>

/**
 * The scheduled check: every organization with assembly orders, invariants I1 to I6, read only. Returns false for
 * other crons so the Worker can chain handlers. A failing invariant is logged, never written away: the run changes
 * nothing in the database.
 *
 * A failed run also throws, because the ops alert path reads Workers outcomes and not log lines
 * (docs/ops/prod-monitoring.md): a run that only logged would look successful and nobody would be told. The throw
 * carries the organization and invariant ids, and the structured line above it stays for the detail. Nothing is
 * written either way.
 */
export function createAssemblyScheduled(checkAll: CheckAll = () => getAssemblyReconciliation().checkAllOrganizations()) {
  return async function scheduled(controller: { cron: string }): Promise<boolean> {
    if (controller.cron !== ASSEMBLY_RECONCILIATION_CRON) return false
    const out = await checkAll()
    if (out.failing.length > 0) {
      log("assembly-order.reconciliation.failed", { checked: out.checked, failing: out.failing })
      throw new Error(
        `assembly reconciliation failed: ${out.failing
          .map((f) => `${f.orgId} ${f.invariants.join(",")}`)
          .join("; ")} (checked ${out.checked})`
      )
    }
    log("assembly-order.reconciliation.ok", { checked: out.checked })
    return true
  }
}

export const assemblyOrderWorker = { scheduled: createAssemblyScheduled() }
