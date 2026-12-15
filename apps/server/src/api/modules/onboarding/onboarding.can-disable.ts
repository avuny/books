import { FINAL_SETTLEMENT_PENDING_STATUSES } from "@avuny/contracts/onboarding"
import type {
  CanDisableResult,
  OnboardingServiceDeps,
} from "./onboarding.types.js"

/**
 * `canDisable(orgId)` (SPEC §2, FEATURES-SPEC §6): blockers as data.
 * - Open instances (NOT_STARTED / IN_PROGRESS) block (they are live
 *   onboarding/offboarding work).
 * - Pending settlements (DRAFT / REVIEWED) block (they are live
 *   exit work awaiting review/approval).
 * - APPROVED settlements do NOT block: they are decided, only the
 *   accounting post is outstanding (D-ONB-2), and disabling must
 *   never delete data or touch posted records.
 * - No module depends on hr_onboarding yet, so no dependent-module
 *   blocker is returned; verify at build time if a dependent appears.
 */
export async function canDisableOnboarding(
  deps: Pick<OnboardingServiceDeps, "instances" | "settlements">,
  orgId: string
): Promise<CanDisableResult> {
  const blockers: CanDisableResult["blockers"] = []

  const openInstances = await deps.instances.countOpen(orgId)
  if (openInstances > 0) {
    blockers.push({
      code: "HR_ONBOARDING_HAS_OPEN_INSTANCES",
      what: `${openInstances} open checklist instance(s) would be hidden`,
      howMany: openInstances,
      link: `/organization/${orgId}/hr/checklists`,
    })
  }

  const pendingSettlements = await deps.settlements.countByStatuses(
    orgId,
    [...FINAL_SETTLEMENT_PENDING_STATUSES]
  )
  if (pendingSettlements > 0) {
    blockers.push({
      code: "HR_ONBOARDING_HAS_DRAFT_SETTLEMENTS",
      what: `${pendingSettlements} draft or reviewed final settlement(s) would be hidden`,
      howMany: pendingSettlements,
      link: `/organization/${orgId}/hr/settlements`,
    })
  }

  return { allowed: blockers.length === 0, blockers }
}
