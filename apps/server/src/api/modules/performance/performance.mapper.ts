import type {
  HrFeedbackRequest,
  HrGoal,
  HrReview,
  HrReviewCycle,
  HrReviewRevision,
  HrReviewTemplate,
} from "@avuny/db"
import type {
  FeedbackRequestDto,
  FeedbackRequestStatus,
  FeedbackResponse,
  GoalDto,
  GoalStatus,
  ReviewCycleDto,
  ReviewCycleStatus,
  ReviewDto,
  ReviewRatingScale,
  ReviewRevisionDto,
  ReviewSectionResponse,
  ReviewStatus,
  ReviewTemplateDto,
  ReviewTemplateSection,
} from "@avuny/contracts/performance"
import { formatDateColumn } from "../shared/date-column.js"

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null)

/**
 * Schema notes:
 * - `hr_goals.due_date` and `hr_review_cycles.period_start` /
 *   `period_end` are `date` columns: the driver returns `Date`
 *   objects despite the string row type, so they are formatted to
 *   plain "YYYY-MM-DD" at this boundary (#1351).
 * - `hr_reviews.submitted_at` / `reviewed_at` / `closed_at` and
 *   `hr_feedback_requests.submitted_at` are timestamptz: Date|null.
 * - `hr_review_templates.sections` / `rating_scale`,
 *   `hr_reviews.self_sections` / `manager_sections` / `rating_scale`
 *   and `hr_feedback_requests.response` are jsonb: cast to the
 *   contracts shapes here. They were validated against the contracts
 *   Zod schemas at write time, so the cast cannot see an invalid
 *   shape from a service-written row.
 * - `hr_review_revisions` has no `deleted_at`: history rows are
 *   never deleted, so the DTO carries no deleted marker.
 */

/* ---------- goals ---------- */

export function toGoalDto(row: HrGoal, employeeName: string | null): GoalDto {
  return {
    id: row.id,
    orgId: row.orgId,
    employeeId: row.employeeId,
    employeeName,
    cycleId: row.cycleId,
    title: row.title,
    target: row.target,
    weightBps: row.weightBps,
    dueDate: formatDateColumn(row.dueDate),
    progress: row.progress,
    status: row.status as GoalStatus,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/* ---------- review cycles ---------- */

export function toReviewCycleDto(
  row: HrReviewCycle,
  reviewCount: number
): ReviewCycleDto {
  return {
    id: row.id,
    orgId: row.orgId,
    name: row.name,
    periodStart: formatDateColumn(row.periodStart),
    periodEnd: formatDateColumn(row.periodEnd),
    status: row.status as ReviewCycleStatus,
    templateId: row.templateId,
    reviewCount,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/* ---------- review templates ---------- */

export function toReviewTemplateDto(row: HrReviewTemplate): ReviewTemplateDto {
  return {
    id: row.id,
    orgId: row.orgId,
    cycleId: row.cycleId,
    name: row.name,
    sections: row.sections as ReviewTemplateSection[],
    ratingScale: row.ratingScale as ReviewRatingScale,
    isActive: row.isActive,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/* ---------- reviews ---------- */

/**
 * Review DTO. `selfSections` / `managerSections` are the snapshotted
 * copies of the template's sections at creation (design-package note:
 * later template edits never rewrite a running review).
 * `employeeName` is resolved by the service through the EmployeePort
 * and passed in — the DTO carries the display name so the web never
 * joins it from a roster page.
 */
export function toReviewDto(
  row: HrReview,
  employeeName: string | null
): ReviewDto {
  return {
    id: row.id,
    orgId: row.orgId,
    cycleId: row.cycleId,
    employeeId: row.employeeId,
    employeeName,
    templateId: row.templateId,
    status: row.status as ReviewStatus,
    selfSections: row.selfSections as ReviewSectionResponse[],
    managerSections: row.managerSections as ReviewSectionResponse[],
    ratingScale: (row.ratingScale as ReviewRatingScale | null) ?? null,
    finalRating: row.finalRating,
    submittedAt: iso(row.submittedAt),
    reviewedAt: iso(row.reviewedAt),
    closedAt: iso(row.closedAt),
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/* ---------- 360 feedback requests ---------- */

/**
 * Feedback request DTO. `includeResponse` is decided by the service
 * (R3, D-PERF-7): an anonymous response is rendered only when the
 * submitted anonymous responder count reaches the org setting; below
 * the threshold — or when the setting is unset — the response is null
 * and no count is exposed (AC3). A non-anonymous response is always
 * rendered (named feedback, interview-feedback precedent). The mapper
 * only renders; it never decides.
 * `respondentName` is resolved by the service through the EmployeePort
 * and passed in.
 */
export function toFeedbackRequestDto(
  row: HrFeedbackRequest,
  respondentName: string | null,
  includeResponse: boolean
): FeedbackRequestDto {
  return {
    id: row.id,
    orgId: row.orgId,
    reviewId: row.reviewId,
    respondentId: row.respondentId,
    respondentName,
    isAnonymous: row.isAnonymous,
    status: row.status as FeedbackRequestStatus,
    response: includeResponse
      ? ((row.response as FeedbackResponse | null) ?? null)
      : null,
    submittedAt: iso(row.submittedAt),
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/* ---------- review revisions ---------- */

export function toReviewRevisionDto(row: HrReviewRevision): ReviewRevisionDto {
  return {
    id: row.id,
    orgId: row.orgId,
    reviewId: row.reviewId,
    changedField: row.changedField,
    oldValue: row.oldValue,
    newValue: row.newValue,
    reason: row.reason,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}
