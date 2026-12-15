import type {
  FeedbackRequestStatus,
  GoalStatus,
  ReviewCycleStatus,
  ReviewStatus,
} from "../types.js"

/**
 * Pure UI transition rules for performance. These mirror the server
 * rules so the UI only offers moves the server accepts; the server is
 * the authority and refuses anything else. Status moves through PATCH
 * (D-PERF-17); CLOSED is reached only through the close endpoint, so
 * no status select ever offers it.
 */

/** Goals: DRAFT → ACTIVE → COMPLETED / CANCELLED; CANCELLED terminal. */
export function canEditGoal(status: GoalStatus): boolean {
  return status === "DRAFT" || status === "ACTIVE"
}

/** Goal delete: DRAFT only (TEST-PLAN: delete refused unless DRAFT). */
export function canDeleteGoal(status: GoalStatus): boolean {
  return status === "DRAFT"
}

/**
 * Edit-dialog status options (#1352): the record's current status
 * first, then the legal targets, so the select opens on the current
 * value instead of the placeholder. Re-selecting the current status
 * sends no status (the mappers strip it).
 */
export function goalStatusOptions(
  status: GoalStatus,
): readonly GoalStatus[] {
  return [status, ...allowedGoalStatusTargets(status)]
}

export function allowedGoalStatusTargets(
  status: GoalStatus,
): readonly GoalStatus[] {
  switch (status) {
    case "DRAFT":
      return ["ACTIVE", "CANCELLED"]
    case "ACTIVE":
      return ["COMPLETED", "CANCELLED"]
    default:
      return []
  }
}

/** Cycles: a CLOSED cycle is read-only (R2). */
export function canEditReviewCycle(status: ReviewCycleStatus): boolean {
  return status !== "CLOSED"
}

/** Cycle delete: never while CLOSED; the server also refuses while
 * reviews exist (HR_REVIEW_CYCLE_REFERENCED, 409). */
export function canDeleteReviewCycle(status: ReviewCycleStatus): boolean {
  return status !== "CLOSED"
}

/** Cycle open moves DRAFT → OPEN (#1353: a named header action, not
 * only the Edit dialog's Status select). */
export function canOpenReviewCycle(status: ReviewCycleStatus): boolean {
  return status === "DRAFT"
}

/** Cycle close moves OPEN → CLOSED (D-PERF-4); DRAFT opens via PATCH. */
export function canCloseReviewCycle(status: ReviewCycleStatus): boolean {
  return status === "OPEN"
}

export function reviewCycleStatusOptions(
  status: ReviewCycleStatus,
): readonly ReviewCycleStatus[] {
  return [status, ...allowedReviewCycleStatusTargets(status)]
}

export function allowedReviewCycleStatusTargets(
  status: ReviewCycleStatus,
): readonly ReviewCycleStatus[] {
  return status === "DRAFT" ? ["OPEN"] : []
}

/**
 * Templates live under a cycle (D-PERF-3): they change only while the
 * cycle is not CLOSED. A running review keeps its snapshot, so template
 * edits never rewrite it (D-PERF-1 design-package note).
 */
export function canEditReviewTemplate(cycleStatus: ReviewCycleStatus): boolean {
  return cycleStatus !== "CLOSED"
}

export function canDeleteReviewTemplate(
  cycleStatus: ReviewCycleStatus,
): boolean {
  return cycleStatus !== "CLOSED"
}

/** Reviews: a CLOSED review is read-only; corrections are revision
 * entries (R2, D-PERF-8). */
export function canEditReview(status: ReviewStatus): boolean {
  return status !== "CLOSED"
}

/**
 * Review delete (D-PERF-2): never for a CLOSED review, and never while
 * its cycle is CLOSED. The list does not carry the cycle status, so a
 * null cycle status means "unknown" and only the review status gates;
 * the server refuses the closed-cycle case with
 * HR_REVIEW_INVALID_STATE (409).
 */
export function canDeleteReview(
  status: ReviewStatus,
  cycleStatus?: ReviewCycleStatus | null,
): boolean {
  return status !== "CLOSED" && cycleStatus !== "CLOSED"
}

/** Review close moves REVIEWED → CLOSED and enforces R1 (D-PERF-4). */
export function canCloseReview(status: ReviewStatus): boolean {
  return status === "REVIEWED"
}

export function reviewStatusOptions(
  status: ReviewStatus,
): readonly ReviewStatus[] {
  return [status, ...allowedReviewStatusTargets(status)]
}

export function allowedReviewStatusTargets(
  status: ReviewStatus,
): readonly ReviewStatus[] {
  switch (status) {
    case "DRAFT":
      return ["IN_PROGRESS"]
    case "IN_PROGRESS":
      return ["SUBMITTED"]
    case "SUBMITTED":
      return ["REVIEWED"]
    default:
      return []
  }
}

/**
 * The named forward action a review offers in its detail header
 * (#1353), or null when the lifecycle has no PATCH move left
 * (REVIEWED closes through the close endpoint; CLOSED is terminal).
 * Before this, Submit/Review existed only as the single unnamed
 * option in the Edit dialog's Status select.
 */
export type ReviewTransitionAction = "start" | "submit" | "markReviewed"

export function reviewTransitionAction(
  status: ReviewStatus,
): { action: ReviewTransitionAction; target: ReviewStatus } | null {
  switch (status) {
    case "DRAFT":
      return { action: "start", target: "IN_PROGRESS" }
    case "IN_PROGRESS":
      return { action: "submit", target: "SUBMITTED" }
    case "SUBMITTED":
      return { action: "markReviewed", target: "REVIEWED" }
    default:
      return null
  }
}

/** Feedback: INVITED → SUBMITTED carries the response (D-PERF-17). */
export function canRespondFeedbackRequest(
  status: FeedbackRequestStatus,
): boolean {
  return status === "INVITED"
}

export function allowedFeedbackRequestStatusTargets(
  status: FeedbackRequestStatus,
): readonly FeedbackRequestStatus[] {
  return status === "INVITED" ? ["SUBMITTED"] : []
}

/**
 * Revisions are append-only (D-PERF-8): a correction to a CLOSED review
 * writes a revision entry with a reason. An open review is corrected
 * by editing it, not by a revision.
 */
export function canCreateReviewRevision(reviewStatus: ReviewStatus): boolean {
  return reviewStatus === "CLOSED"
}
