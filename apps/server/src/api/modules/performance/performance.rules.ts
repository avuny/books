import type { EmployeeStatus } from "@avuny/contracts/employee"
import type {
  FeedbackRequestStatus,
  GoalStatus,
  ReviewCycleStatus,
  ReviewRatingScale,
  ReviewStatus,
} from "@avuny/contracts/performance"
import {
  FEEDBACK_REQUEST_PENDING_STATUSES,
  GOAL_DRAFT_STATUSES,
  REVIEW_CYCLE_OPEN_STATUSES,
  REVIEW_OPEN_STATUSES,
} from "@avuny/contracts/performance"

/**
 * Pure, unit-testable transition/validation rules; no I/O. Status
 * params are `string` because DB rows type status as varchar; an
 * unknown status simply matches no transition.
 * (lead.rules.ts pattern.)
 */

/* ---------- review start ---------- */

/**
 * A review may start only for an ACTIVE employee (D-PERF-10). A DRAFT
 * employee has no goals yet; SUSPENDED / ON_LEAVE / TERMINATED never
 * start one.
 */
export function employeeCanStartReview(status: string): boolean {
  return status === "ACTIVE"
}

/* ---------- goal transitions (D-PERF-17) ---------- */

/**
 * Status moves through PATCH: DRAFT → ACTIVE → COMPLETED / CANCELLED.
 * A DRAFT goal may also be cancelled outright. COMPLETED and CANCELLED
 * are terminal. A PATCH that repeats the current status is a no-op
 * move and is allowed.
 */
const GOAL_TRANSITIONS: Record<GoalStatus, readonly GoalStatus[]> = {
  DRAFT: ["ACTIVE", "CANCELLED"],
  ACTIVE: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
}

export function canMoveGoalStatus(from: string, to: string): boolean {
  return from === to || (GOAL_TRANSITIONS[from as GoalStatus] ?? []).includes(to as GoalStatus)
}

/** Delete is DRAFT only (hr_goals comment: service-enforced). */
export function canDeleteGoal(status: string): boolean {
  return status === "DRAFT"
}

/** Draft goal statuses for canDisable (D-PERF-11). */
export function isGoalDraft(status: string): boolean {
  return (GOAL_DRAFT_STATUSES as readonly string[]).includes(status)
}

/* ---------- review cycle transitions (D-PERF-17) ---------- */

/**
 * Status moves through PATCH: DRAFT → OPEN only. CLOSED is never a
 * PATCH target — it is reached through the close endpoint only
 * (D-PERF-4), and a CLOSED cycle refuses edits (R2).
 */
export function canMoveCycleStatus(
  from: string,
  to: string
): boolean {
  if (to === "CLOSED") return false
  return from === to || (from === "DRAFT" && to === "OPEN")
}

/** Close moves OPEN → CLOSED only (D-PERF-4). */
export function canCloseCycle(status: string): boolean {
  return status === "OPEN"
}

/** A CLOSED cycle is read-only (R2). */
export function isCycleClosed(status: string): boolean {
  return status === "CLOSED"
}

/** Delete is refused on a CLOSED cycle (R2 read-only). */
export function canDeleteCycle(status: string): boolean {
  return !isCycleClosed(status)
}

/** Open cycle statuses for canDisable (D-PERF-11). */
export function isCycleOpen(status: string): boolean {
  return (REVIEW_CYCLE_OPEN_STATUSES as readonly string[]).includes(status)
}

/* ---------- review transitions (D-PERF-17) ---------- */

/**
 * Status moves through PATCH: DRAFT → IN_PROGRESS → SUBMITTED →
 * REVIEWED. CLOSED is never a PATCH target — it is reached through
 * the close endpoint only (D-PERF-4), and a CLOSED review refuses
 * edits (R2, corrections are revision entries).
 */
const REVIEW_TRANSITIONS: Record<ReviewStatus, readonly ReviewStatus[]> = {
  DRAFT: ["IN_PROGRESS"],
  IN_PROGRESS: ["SUBMITTED"],
  SUBMITTED: ["REVIEWED"],
  REVIEWED: [],
  CLOSED: [],
}

export function canMoveReviewStatus(
  from: string,
  to: string
): boolean {
  if (to === "CLOSED") return false
  return from === to || (REVIEW_TRANSITIONS[from as ReviewStatus] ?? []).includes(to as ReviewStatus)
}

/** Close moves REVIEWED → CLOSED only (D-PERF-4). */
export function canCloseReview(status: string): boolean {
  return status === "REVIEWED"
}

/** A CLOSED review is read-only (R2). */
export function isReviewClosed(status: string): boolean {
  return status === "CLOSED"
}

/**
 * Delete is allowed only while the review is not CLOSED and its cycle
 * is not CLOSED (D-PERF-2).
 */
export function canDeleteReview(
  status: string,
  cycleStatus: string
): boolean {
  return !isReviewClosed(status) && !isCycleClosed(cycleStatus)
}

/** Open review statuses for canDisable (D-PERF-11). */
export function isReviewOpen(status: string): boolean {
  return (REVIEW_OPEN_STATUSES as readonly string[]).includes(status)
}

/* ---------- R1 weights (SPEC §4 R1) ---------- */

/**
 * The employee's goals in the cycle must sum to 10000 bps before the
 * review can close. The service passes the SQL sum from
 * `goals.sumWeightsByEmployeeAndCycle` (alive goals for the employee
 * in the cycle, excluding CANCELLED goals — abandoned work carries no
 * review weight; goals with no cycle count toward no close, D-PERF-5).
 * A missing or empty goal set sums to 0 and refuses.
 */
export function weightsSumToClose(totalWeightBps: number): boolean {
  return totalWeightBps === 10000
}

/* ---------- review sections / rating scale ---------- */

/**
 * A rating is valid against the review's snapshotted rating scale:
 * null (unrated) always passes; otherwise min ≤ rating ≤ max. The
 * scale is data (SPEC §1), so there is no range CHECK on the column
 * — the service enforces it.
 */
export function ratingWithinScale(
  rating: number | null,
  scale: ReviewRatingScale | null
): boolean {
  if (rating === null) return true
  if (scale === null) return false
  return rating >= scale.min && rating <= scale.max
}

/**
 * Submitted section keys must match the review's snapshotted sections:
 * every key must exist in the snapshot, with no duplicates. The
 * snapshot is the template copy at creation, so a key the template
 * never had (or a repeated key) is refused rather than stored.
 */
export function reviewSectionKeysValid(
  submittedKeys: readonly string[],
  snapshotKeys: readonly string[]
): boolean {
  if (new Set(submittedKeys).size !== submittedKeys.length) return false
  return submittedKeys.every((key) => snapshotKeys.includes(key))
}

/* ---------- 360 feedback (D-PERF-6, R3) ---------- */

/** A feedback request is created only while the review is IN_PROGRESS. */
export function canCreateFeedbackRequest(status: string): boolean {
  return status === "IN_PROGRESS"
}

/** Responding moves INVITED → SUBMITTED only (D-PERF-17). */
export function canRespondFeedback(status: string): boolean {
  return status === "INVITED"
}

/**
 * Delete is INVITED only: a SUBMITTED response is history (interview
 * feedback precedent — no delete of a submitted response).
 */
export function canDeleteFeedbackRequest(status: string): boolean {
  return status === "INVITED"
}

/** Pending feedback statuses for canDisable (D-PERF-11). */
export function isFeedbackPending(status: string): boolean {
  return (FEEDBACK_REQUEST_PENDING_STATUSES as readonly string[]).includes(
    status
  )
}

/**
 * R3 aggregate visibility (D-PERF-7): anonymous aggregates show only
 * when the setting is set and the submitted anonymous responder count
 * reaches it. An unset setting (null) means the aggregate is not
 * shown at all; below the threshold neither the aggregate nor the
 * count is shown (AC3).
 */
export function feedbackAggregateVisible(
  submittedAnonymousCount: number,
  minResponders: number | null
): boolean {
  return minResponders !== null && submittedAnonymousCount >= minResponders
}

export const performanceRules = {
  employeeCanStartReview,
  canMoveGoalStatus,
  canDeleteGoal,
  isGoalDraft,
  canMoveCycleStatus,
  canCloseCycle,
  isCycleClosed,
  canDeleteCycle,
  isCycleOpen,
  canMoveReviewStatus,
  canCloseReview,
  isReviewClosed,
  canDeleteReview,
  isReviewOpen,
  weightsSumToClose,
  ratingWithinScale,
  reviewSectionKeysValid,
  canCreateFeedbackRequest,
  canRespondFeedback,
  canDeleteFeedbackRequest,
  isFeedbackPending,
  feedbackAggregateVisible,
}
