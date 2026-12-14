import type { ModuleInUseBlocker } from "@avuny/entitlements"
import type { DB, Tx } from "@avuny/db"
import { canDisableReports } from "./reports.can-disable.js"

/**
 * Module facts for hr_reports (D-REP-14, #476): the facts the module
 * supplies before it may be switched off, registered in
 * `organization-module/module-facts.ts` (MODULE_FACTS).
 *
 * Reports owns no drafts or pending approvals and its snapshot
 * history never blocks (D-REP-2/14), so the facts are always empty:
 * switching `hr_reports` off is the plain switch, deletes nothing,
 * and re-enabling restores the exact prior state. Both halves land
 * together — `canDisableReports` here AND the `hr_reports` entry in
 * MODULE_FACTS (training/performance precedent).
 */
export async function reportsModuleFacts(
  _tx: DB | Tx,
  orgId: string
): Promise<ModuleInUseBlocker[]> {
  const { blockers } = await canDisableReports({}, orgId)
  return blockers.map((blocker) => ({
    code: blocker.code,
    message: blocker.what,
  }))
}
