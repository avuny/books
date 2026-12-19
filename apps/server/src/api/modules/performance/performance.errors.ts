import { PerformanceErrorCode } from "@avuny/contracts/performance"
import type { ErrorMeta } from "@avuny/utils"

export { PerformanceErrorCode }

/**
 * HTTP metadata for every performance domain error. Statuses follow the
 * contracts error table (leave precedent): not-found is 404, module
 * disabled / scope denial is 403, bad transition / duplicate /
 * referenced / weights-incomplete is 409.
 *
 * HR_PERFORMANCE_HAS_DRAFT_GOALS / HR_PERFORMANCE_HAS_OPEN_CYCLES /
 * HR_PERFORMANCE_HAS_OPEN_REVIEWS / HR_PERFORMANCE_HAS_PENDING_FEEDBACK
 * are canDisable blocker codes, not HTTP errors: they carry no status
 * and have no entry here.
 *
 * The per-resource *_MODULE_DISABLED codes are mapped here (one per
 * registry resource, org-structure precedent); the service gate itself
 * returns the module-level HR_PERFORMANCE_MODULE_DISABLED for every
 * write in the module (onboarding precedent: its service returns
 * HR_ONBOARDING_MODULE_DISABLED while the per-resource codes stay
 * mapped for the future).
 */
export const goalErrorsHttpMap = {
  HR_GOAL_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Goal not found",
  },
  HR_GOAL_FORBIDDEN: {
    statusCode: 403,
    responseMessage: "You do not have permission to perform this goal action",
  },
  HR_GOAL_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Goals are disabled for this organization",
  },
  HR_GOAL_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This goal cannot change in its current state",
  },
  HR_GOAL_EMPLOYEE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Employee not found",
  },
} as const satisfies Record<
  | "HR_GOAL_NOT_FOUND"
  | "HR_GOAL_FORBIDDEN"
  | "HR_GOAL_MODULE_DISABLED"
  | "HR_GOAL_INVALID_STATE"
  | "HR_GOAL_EMPLOYEE_NOT_FOUND",
  ErrorMeta
>

export const reviewCycleErrorsHttpMap = {
  HR_REVIEW_CYCLE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Review cycle not found",
  },
  HR_REVIEW_CYCLE_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this review cycle action",
  },
  HR_REVIEW_CYCLE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Review cycles are disabled for this organization",
  },
  HR_REVIEW_CYCLE_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This review cycle cannot change in its current state",
  },
  HR_REVIEW_CYCLE_REFERENCED: {
    statusCode: 409,
    responseMessage:
      "This review cycle still has reviews and cannot be deleted",
  },
} as const satisfies Record<
  | "HR_REVIEW_CYCLE_NOT_FOUND"
  | "HR_REVIEW_CYCLE_FORBIDDEN"
  | "HR_REVIEW_CYCLE_MODULE_DISABLED"
  | "HR_REVIEW_CYCLE_INVALID_STATE"
  | "HR_REVIEW_CYCLE_REFERENCED",
  ErrorMeta
>

export const reviewTemplateErrorsHttpMap = {
  HR_REVIEW_TEMPLATE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Review template not found",
  },
  HR_REVIEW_TEMPLATE_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this review template action",
  },
  HR_REVIEW_TEMPLATE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Review templates are disabled for this organization",
  },
  HR_REVIEW_TEMPLATE_INVALID_STATE: {
    statusCode: 409,
    responseMessage:
      "This review template cannot change in its current state",
  },
} as const satisfies Record<
  | "HR_REVIEW_TEMPLATE_NOT_FOUND"
  | "HR_REVIEW_TEMPLATE_FORBIDDEN"
  | "HR_REVIEW_TEMPLATE_MODULE_DISABLED"
  | "HR_REVIEW_TEMPLATE_INVALID_STATE",
  ErrorMeta
>

export const reviewErrorsHttpMap = {
  HR_REVIEW_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Review not found",
  },
  HR_REVIEW_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this review action",
  },
  HR_REVIEW_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Reviews are disabled for this organization",
  },
  HR_REVIEW_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This review cannot change in its current state",
  },
  HR_REVIEW_EMPLOYEE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Employee not found",
  },
  HR_REVIEW_WEIGHTS_INCOMPLETE: {
    statusCode: 409,
    responseMessage:
      "The employee's goals in this cycle do not total 10000 basis points yet",
  },
  HR_REVIEW_TEMPLATE_REQUIRED: {
    statusCode: 409,
    responseMessage:
      "This review cycle has no template yet, so a review in it would have no rating scale. Add a template to the cycle and set it as the cycle's template, then start the review.",
  },
} as const satisfies Record<
  | "HR_REVIEW_NOT_FOUND"
  | "HR_REVIEW_FORBIDDEN"
  | "HR_REVIEW_MODULE_DISABLED"
  | "HR_REVIEW_INVALID_STATE"
  | "HR_REVIEW_EMPLOYEE_NOT_FOUND"
  | "HR_REVIEW_WEIGHTS_INCOMPLETE"
  | "HR_REVIEW_TEMPLATE_REQUIRED",
  ErrorMeta
>

export const feedbackErrorsHttpMap = {
  HR_FEEDBACK_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Feedback request not found",
  },
  HR_FEEDBACK_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this feedback action",
  },
  HR_FEEDBACK_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Feedback requests are disabled for this organization",
  },
  HR_FEEDBACK_INVALID_STATE: {
    statusCode: 409,
    responseMessage:
      "This feedback request cannot change in its current state",
  },
  HR_FEEDBACK_EMPLOYEE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Employee not found",
  },
} as const satisfies Record<
  | "HR_FEEDBACK_NOT_FOUND"
  | "HR_FEEDBACK_FORBIDDEN"
  | "HR_FEEDBACK_MODULE_DISABLED"
  | "HR_FEEDBACK_INVALID_STATE"
  | "HR_FEEDBACK_EMPLOYEE_NOT_FOUND",
  ErrorMeta
>

export const performanceErrorsHttpMap = {
  HR_PERFORMANCE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Performance is disabled for this organization",
  },
} as const satisfies Record<"HR_PERFORMANCE_MODULE_DISABLED", ErrorMeta>
