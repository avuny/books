import type {
  CanDisableResult,
  TrainingServiceDeps,
} from "./training.types.js"

/**
 * `canDisable(orgId)` (SPEC §2, FEATURES-SPEC §6, D-TRN-12):
 * blockers as data.
 * - Future DRAFT/SCHEDULED sessions block (live scheduled work).
 * - ENROLLED enrollments on future sessions block (people are
 *   booked into those sessions).
 * - Pending certification reminders block (in-app notifications
 *   still awaiting their expiry window).
 * - Completed/cancelled sessions, attended/absent/cancelled
 *   enrollments, sent/cancelled reminders, courses and
 *   certifications themselves do NOT block: they are history, and
 *   disabling must never delete data. Re-enabling restores the exact
 *   prior state and grants.
 * - No module depends on hr_training yet, so no dependent-module
 *   blocker is returned; verify at build time if a dependent appears.
 */
export async function canDisableTraining(
  deps: Pick<
    TrainingServiceDeps,
    "sessions" | "enrollments" | "reminders" | "clock"
  >,
  orgId: string
): Promise<CanDisableResult> {
  const now = deps.clock?.now() ?? new Date()
  const blockers: CanDisableResult["blockers"] = []

  const futureSessions = await deps.sessions.countFutureBlocking(orgId, now)
  if (futureSessions > 0) {
    blockers.push({
      code: "HR_TRAINING_HAS_FUTURE_SESSIONS",
      what: `${futureSessions} future training session(s) would be hidden`,
      howMany: futureSessions,
      link: `/organization/${orgId}/hr/training`,
    })
  }

  const activeEnrollments =
    await deps.enrollments.countEnrolledOnFutureSessions(orgId, now)
  if (activeEnrollments > 0) {
    blockers.push({
      code: "HR_TRAINING_HAS_ACTIVE_ENROLLMENTS",
      what: `${activeEnrollments} active enrollment(s) on future sessions would be hidden`,
      howMany: activeEnrollments,
      link: `/organization/${orgId}/hr/training`,
    })
  }

  const pendingReminders = await deps.reminders.countPending(orgId)
  if (pendingReminders > 0) {
    blockers.push({
      code: "HR_TRAINING_HAS_PENDING_REMINDERS",
      what: `${pendingReminders} pending certification reminder(s) would be hidden`,
      howMany: pendingReminders,
      link: `/organization/${orgId}/hr/certifications`,
    })
  }

  return { allowed: blockers.length === 0, blockers }
}
