import type {
  CanDisableResult,
  RecruitmentServiceDeps,
} from "./recruitment.types.js"

/**
 * `canDisable(orgId)` (R12, FEATURES-SPEC §6): blockers as data.
 * - DRAFT openings block (they are live hiring work).
 * - Pending offers (DRAFT or SENT) block (they are live negotiations).
 * - In-flight applications do NOT block (open question recorded for
 *   Bot-001; TEST-PLAN narrows to DRAFT openings + pending offers).
 * - No module depends on hr_recruitment yet, so no dependent-module
 *   blocker is returned; verify at build time if a dependent appears.
 */
export async function canDisableRecruitment(
  deps: Pick<RecruitmentServiceDeps, "jobOpenings" | "offers">,
  orgId: string
): Promise<CanDisableResult> {
  const blockers: CanDisableResult["blockers"] = []

  const { total: draftCount } = await deps.jobOpenings.list(orgId, {
    status: "DRAFT",
    page: 1,
    pageSize: 1,
  })
  if (draftCount > 0) {
    blockers.push({
      code: "HR_RECRUITMENT_HAS_DRAFT_OPENINGS",
      what: `${draftCount} draft job opening(s) would be hidden`,
      howMany: draftCount,
      link: `/organization/${orgId}/hr/recruitment?status=DRAFT`,
    })
  }

  const pendingOffers = await deps.offers.countPending(orgId)
  if (pendingOffers > 0) {
    blockers.push({
      code: "HR_RECRUITMENT_HAS_PENDING_OFFERS",
      what: `${pendingOffers} pending offer(s) (draft or sent) would be hidden`,
      howMany: pendingOffers,
      link: `/organization/${orgId}/hr/applicants`,
    })
  }

  return { allowed: blockers.length === 0, blockers }
}
