import {
  FEEDBACK_REQUEST_PENDING_STATUSES,
  GOAL_DRAFT_STATUSES,
  REVIEW_CYCLE_OPEN_STATUSES,
  REVIEW_OPEN_STATUSES,
} from "@avuny/contracts/performance"
import type {
  CanDisableResult,
  PerformanceServiceDeps,
} from "./performance.types.js"

/**
 * `canDisable(orgId)` (SPEC §2, FEATURES-SPEC §6): blockers as data.
 * - Draft goals block (they are live goal work).
 * - Open cycles (DRAFT / OPEN) block (they are live review periods).
 * - Non-CLOSED reviews block (they are live review work).
 * - Invited feedback requests block (they are live 360 invitations).
 * - CLOSED cycles and CLOSED reviews do NOT block: they are decided,
 *   read-only history, and disabling must never delete data.
 * - No module depends on hr_performance yet, so no dependent-module
 *   blocker is returned; verify at build time if a dependent appears.
 */
export async function canDisablePerformance(
  deps: Pick<
    PerformanceServiceDeps,
    "goals" | "cycles" | "reviews" | "feedback"
  >,
  orgId: string
): Promise<CanDisableResult> {
  const blockers: CanDisableResult["blockers"] = []

  const draftGoals = await deps.goals.countByStatuses(orgId, [
    ...GOAL_DRAFT_STATUSES,
  ])
  if (draftGoals > 0) {
    blockers.push({
      code: "HR_PERFORMANCE_HAS_DRAFT_GOALS",
      what: `${draftGoals} draft goal(s) would be hidden`,
      howMany: draftGoals,
      link: `/organization/${orgId}/hr/goals`,
    })
  }

  const openCycles = await deps.cycles.countByStatuses(orgId, [
    ...REVIEW_CYCLE_OPEN_STATUSES,
  ])
  if (openCycles > 0) {
    blockers.push({
      code: "HR_PERFORMANCE_HAS_OPEN_CYCLES",
      what: `${openCycles} open review cycle(s) would be hidden`,
      howMany: openCycles,
      link: `/organization/${orgId}/hr/reviews`,
    })
  }

  const openReviews = await deps.reviews.countByStatuses(orgId, [
    ...REVIEW_OPEN_STATUSES,
  ])
  if (openReviews > 0) {
    blockers.push({
      code: "HR_PERFORMANCE_HAS_OPEN_REVIEWS",
      what: `${openReviews} open review(s) would be hidden`,
      howMany: openReviews,
      link: `/organization/${orgId}/hr/reviews`,
    })
  }

  const pendingFeedback = await deps.feedback.countByStatuses(orgId, [
    ...FEEDBACK_REQUEST_PENDING_STATUSES,
  ])
  if (pendingFeedback > 0) {
    blockers.push({
      code: "HR_PERFORMANCE_HAS_PENDING_FEEDBACK",
      what: `${pendingFeedback} pending feedback request(s) would be hidden`,
      howMany: pendingFeedback,
      link: `/organization/${orgId}/hr/reviews`,
    })
  }

  return { allowed: blockers.length === 0, blockers }
}
