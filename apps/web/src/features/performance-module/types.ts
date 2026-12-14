import type {
  CloseReviewCycleInput,
  CloseReviewInput,
  CreateFeedbackRequestInput,
  CreateGoalInput,
  CreateReviewCycleInput,
  CreateReviewInput,
  CreateReviewTemplateInput,
  FeedbackRequestDto,
  FeedbackRequestOffsetListResponse,
  FeedbackRequestStatus,
  FeedbackResponse,
  GoalDto,
  GoalOffsetListResponse,
  GoalStatus,
  MyGoalsResponse,
  ReviewCycleDto,
  ReviewCycleOffsetListResponse,
  ReviewCycleStatus,
  ReviewDto,
  ReviewOffsetListResponse,
  ReviewRatingScale,
  ReviewRevisionDto,
  ReviewRevisionOffsetListResponse,
  ReviewSectionResponse,
  ReviewStatus,
  ReviewTemplateDto,
  ReviewTemplateOffsetListResponse,
  ReviewTemplateSection,
  UpdateFeedbackRequestInput,
  UpdateGoalInput,
  UpdateReviewCycleInput,
  UpdateReviewInput,
  UpdateReviewTemplateInput,
} from "@avuny/contracts/performance"
import {
  FEEDBACK_REQUEST_STATUSES,
  GOAL_STATUSES,
  GOAL_WEIGHT_BPS_MAX,
  REVIEW_CYCLE_STATUSES,
  REVIEW_STATUSES,
} from "@avuny/contracts/performance"

export type {
  CloseReviewCycleInput,
  CloseReviewInput,
  CreateFeedbackRequestInput,
  CreateGoalInput,
  CreateReviewCycleInput,
  CreateReviewInput,
  CreateReviewTemplateInput,
  FeedbackRequestDto,
  FeedbackRequestOffsetListResponse,
  FeedbackRequestStatus,
  FeedbackResponse,
  GoalDto,
  GoalOffsetListResponse,
  GoalStatus,
  MyGoalsResponse,
  ReviewCycleDto,
  ReviewCycleOffsetListResponse,
  ReviewCycleStatus,
  ReviewDto,
  ReviewOffsetListResponse,
  ReviewRatingScale,
  ReviewRevisionDto,
  ReviewRevisionOffsetListResponse,
  ReviewSectionResponse,
  ReviewStatus,
  ReviewTemplateDto,
  ReviewTemplateOffsetListResponse,
  ReviewTemplateSection,
  UpdateFeedbackRequestInput,
  UpdateGoalInput,
  UpdateReviewCycleInput,
  UpdateReviewInput,
  UpdateReviewTemplateInput,
}
export {
  FEEDBACK_REQUEST_STATUSES,
  GOAL_STATUSES,
  GOAL_WEIGHT_BPS_MAX,
  REVIEW_CYCLE_STATUSES,
  REVIEW_STATUSES,
}

// RECONCILED (Bot-007, 2026-12-11): every name above is the real
// `packages/contracts/src/performance` export (R1, branch
// bot-007/hr-performance, head fbf81efde7970ffc2a0d3329d630e2e9ecd0ea12)
// — contracts is the source of truth and the web never redefines a
// shape. Review templates and feedback requests are nested rows with
// no registry resource of their own (D-PERF-1); revisions are
// append-only (D-PERF-8); status moves through PATCH (D-PERF-17);
// there is no money and no pay linkage in this module (D-HR-18).

// UI-only types live here, never in the contracts.

/** List tab scope for goals: every goal, or one status. */
export type GoalScope = "all" | GoalStatus

/** List tab scope for my goals: every goal of mine, or one status. */
export type MyGoalScope = "all" | GoalStatus

/** List tab scope for review cycles: every cycle, or one status. */
export type ReviewCycleScope = "all" | ReviewCycleStatus

/** List tab scope for reviews: every review, or one status. */
export type ReviewScope = "all" | ReviewStatus

/** List tab scope for feedback requests: every request, or one status. */
export type FeedbackRequestScope = "all" | FeedbackRequestStatus

/**
 * What the signed-in user may do with performance; used ONLY to show/hide
 * UI. Permission keys are hyphenated (D-REC-3, D-PERF-14). Templates are
 * nested under cycles and feedback requests under reviews (D-PERF-1):
 * their endpoints check the parent's key, so the template/feedback
 * abilities derive from the cycle/review keys. Responding to a feedback
 * request is respondent-gated server-side (D-PERF-6): the UI offers it
 * on every INVITED request and the server refuses non-respondents
 * (HR_FEEDBACK_FORBIDDEN), so there is no respond ability here.
 * There is no `read_sensitive` action in this module (D-PERF-14); R4
 * visibility is a scope rule, not masking.
 */
export interface PerformanceAbilities {
  canListGoals: boolean
  canCreateGoal: boolean
  canReadGoal: boolean
  canUpdateGoal: boolean
  canDeleteGoal: boolean
  canListReviewCycles: boolean
  canCreateReviewCycle: boolean
  canReadReviewCycle: boolean
  canUpdateReviewCycle: boolean
  canDeleteReviewCycle: boolean
  canCloseReviewCycle: boolean
  canListReviewTemplates: boolean
  canCreateReviewTemplate: boolean
  canUpdateReviewTemplate: boolean
  canDeleteReviewTemplate: boolean
  canListReviews: boolean
  canCreateReview: boolean
  canReadReview: boolean
  canUpdateReview: boolean
  canDeleteReview: boolean
  canCloseReview: boolean
  canReadAllReviews: boolean
  canListFeedbackRequests: boolean
  canCreateFeedbackRequest: boolean
  canDeleteFeedbackRequest: boolean
}
