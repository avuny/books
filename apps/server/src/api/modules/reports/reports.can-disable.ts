import type { CanDisableResult } from "./reports.types.js"

/**
 * `canDisable(orgId)` (SPEC section 2, FEATURES-SPEC section 6,
 * D-REP-14): blockers as data.
 *
 * Reports is read-only over other modules' data and owns no drafts
 * or pending approvals, so nothing can block switching `hr_reports`
 * off. Snapshot history is history: it never blocks, is never
 * deleted by the switch, and re-enabling restores the exact prior
 * state and grants. The function still ships (with its module-facts
 * registration) so both halves land together — recruitment's
 * unregistered `canDisableRecruitment` is the precedent for how
 * easily the second half is dropped.
 */
export async function canDisableReports(
  _deps: Record<string, never>,
  _orgId: string
): Promise<CanDisableResult> {
  return { allowed: true, blockers: [] }
}
