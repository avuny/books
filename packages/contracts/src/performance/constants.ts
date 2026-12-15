import type { ActivityLogAction } from "../activity-log/index.js"

export const GOAL_STATUSES = ["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"] as const
export type GoalStatus = (typeof GOAL_STATUSES)[number]

export const REVIEW_CYCLE_STATUSES = ["DRAFT", "OPEN", "CLOSED"] as const
export type ReviewCycleStatus = (typeof REVIEW_CYCLE_STATUSES)[number]

export const REVIEW_STATUSES = [
  "DRAFT",
  "IN_PROGRESS",
  "SUBMITTED",
  "REVIEWED",
  "CLOSED",
] as const
export type ReviewStatus = (typeof REVIEW_STATUSES)[number]

export const FEEDBACK_REQUEST_STATUSES = ["INVITED", "SUBMITTED"] as const
export type FeedbackRequestStatus =
  (typeof FEEDBACK_REQUEST_STATUSES)[number]

/** Goal statuses that count as "draft" for canDisable (D-PERF-11). */
export const GOAL_DRAFT_STATUSES = ["DRAFT"] as const

/** Cycle statuses that count as "open" for canDisable (D-PERF-11). */
export const REVIEW_CYCLE_OPEN_STATUSES = ["DRAFT", "OPEN"] as const

/** Review statuses that count as "open" for canDisable (D-PERF-11). */
export const REVIEW_OPEN_STATUSES = [
  "DRAFT",
  "IN_PROGRESS",
  "SUBMITTED",
  "REVIEWED",
] as const

/** Feedback request statuses that count as "pending" for canDisable (D-PERF-11). */
export const FEEDBACK_REQUEST_PENDING_STATUSES = ["INVITED"] as const

// Audit events (SPEC §8, H13). The action strings are derived from the
// registry (modules/registry.ts) once the performance resources land.
export const PERFORMANCE_AUDIT_EVENTS = {
  GOAL_CREATED: "hr_goal.created",
  GOAL_UPDATED: "hr_goal.updated",
  GOAL_DELETED: "hr_goal.deleted",
  REVIEW_CYCLE_CREATED: "hr_review_cycle.created",
  REVIEW_CYCLE_UPDATED: "hr_review_cycle.updated",
  REVIEW_CYCLE_DELETED: "hr_review_cycle.deleted",
  REVIEW_CYCLE_CLOSED: "hr_review_cycle.closed",
  REVIEW_CREATED: "hr_review.created",
  REVIEW_UPDATED: "hr_review.updated",
  REVIEW_DELETED: "hr_review.deleted",
  REVIEW_CLOSED: "hr_review.closed",
} as const satisfies Record<string, ActivityLogAction>

// Limits that back database check constraints
export const GOAL_TITLE_MIN_LENGTH = 1
export const GOAL_TITLE_MAX_LENGTH = 200 // ck_hr_goal_title_len
export const GOAL_TARGET_MAX_LENGTH = 2000 // ck_hr_goal_target_len
export const GOAL_WEIGHT_BPS_MIN = 0
export const GOAL_WEIGHT_BPS_MAX = 10000 // ck_hr_goal_weight_bps (R1: weights sum to 10000 bps per cycle)
export const GOAL_PROGRESS_MIN = 0
export const GOAL_PROGRESS_MAX = 100 // ck_hr_goal_progress
export const REVIEW_CYCLE_NAME_MIN_LENGTH = 1
export const REVIEW_CYCLE_NAME_MAX_LENGTH = 120 // ck_hr_review_cycle_name_len
export const REVIEW_TEMPLATE_NAME_MIN_LENGTH = 1
export const REVIEW_TEMPLATE_NAME_MAX_LENGTH = 120 // ck_hr_review_template_name_len
export const REVIEW_TEMPLATE_SECTION_KEY_MAX_LENGTH = 100
export const REVIEW_TEMPLATE_SECTION_TITLE_MAX_LENGTH = 200
export const REVIEW_SECTION_TEXT_MAX_LENGTH = 2000
export const FEEDBACK_RESPONSE_TEXT_MAX_LENGTH = 2000
export const REVIEW_REVISION_FIELD_MAX_LENGTH = 100 // ck_hr_review_revision_changed_field_len
export const REVIEW_REVISION_REASON_MIN_LENGTH = 1
export const REVIEW_REVISION_REASON_MAX_LENGTH = 2000 // ck_hr_review_revision_reason_len

// Query & pagination constants
export const PERFORMANCE_DEFAULT_PAGE = 1
export const PERFORMANCE_DEFAULT_PAGE_SIZE = 20
export const PERFORMANCE_MAX_PAGE_SIZE = 100
export const PERFORMANCE_SEARCH_MAX_LENGTH = 100
export const PERFORMANCE_OPTION_DEFAULT_LIMIT = 20
export const PERFORMANCE_OPTION_MAX_LIMIT = 50
