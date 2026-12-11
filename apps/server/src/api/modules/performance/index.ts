/**
 * Performance module barrel (HR 10, #474) — ROUTES stage: the 29
 * hono-route files have landed, so the routes export is live.
 */
export {
  performanceRoutes,
  createPerformanceRoutes,
} from "./hono-routes/index.js"
export {
  PerformanceErrorCode,
  performanceErrorsHttpMap,
} from "./performance.errors.js"
export { performanceErrorMap } from "./performance.error-map.js"
export { PERFORMANCE_PERMISSIONS } from "./performance.permissions.js"
export { createGoalService } from "./goal.service.js"
export { createReviewCycleService } from "./review-cycle.service.js"
export { createReviewService } from "./review.service.js"
export { createGoalRepository } from "./goal.repository.js"
export { createReviewCycleRepository } from "./review-cycle.repository.js"
export { createReviewTemplateRepository } from "./review-cycle.repository.js"
export { createReviewRepository } from "./review.repository.js"
export { createFeedbackRequestRepository } from "./review.repository.js"
export { createReviewRevisionRepository } from "./review.repository.js"
export { performanceRules } from "./performance.rules.js"
export { canDisablePerformance } from "./performance.can-disable.js"
export { performanceModuleFacts } from "./performance.module-facts.js"
export {
  goalService,
  getGoalService,
  reviewCycleService,
  getReviewCycleService,
  reviewService,
  getReviewService,
  goalRepository,
  getGoalRepository,
  reviewCycleRepository,
  getReviewCycleRepository,
  reviewTemplateRepository,
  getReviewTemplateRepository,
  reviewRepository,
  getReviewRepository,
  feedbackRequestRepository,
  getFeedbackRequestRepository,
  reviewRevisionRepository,
  getReviewRevisionRepository,
  getPerformanceCanDisable,
} from "./deps.js"
export {
  createFakeGoalRepository,
  createFakeReviewCycleRepository,
  createFakeReviewTemplateRepository,
  createFakeReviewRepository,
  createFakeFeedbackRequestRepository,
  createFakeReviewRevisionRepository,
  createFakePerformanceDeps,
  makeGoalRow,
  makeReviewCycleRow,
  makeReviewTemplateRow,
  makeReviewRow,
  makeFeedbackRequestRow,
  makeReviewRevisionRow,
  FakeActivityLog,
  FakePermissionChecker,
  FakeModuleGate,
  FakeEmployeePort,
  FakeSettingsPort,
  FakeScopeResolver,
  FakeClock,
  PERFORMANCE_TEST_NOW,
} from "./testing.js"
export type {
  GoalService,
  ReviewCycleService,
  ReviewService,
  PerformanceServiceDeps,
  GoalRepository,
  ReviewCycleRepository,
  ReviewTemplateRepository,
  ReviewRepository,
  FeedbackRequestRepository,
  ReviewRevisionRepository,
  PermissionChecker,
  ModuleGate,
  EmployeePort,
  PerformanceSettingsPort,
  PerformanceScope,
  PerformanceScopeResolver,
  Clock,
  CanDisableResult,
  CanDisableBlocker,
  ActivityLog,
  ActivityLogEntry,
} from "./performance.types.js"
export type { FakePerformanceDeps, SpecResult } from "./testing.js"
export type {
  GoalListFilters,
  GoalPatch,
} from "./goal.repository.js"
export type {
  ReviewCycleListFilters,
  ReviewCyclePatch,
  ReviewTemplateListFilters,
  ReviewTemplatePatch,
} from "./review-cycle.repository.js"
export type {
  ReviewListFilters,
  ReviewPatch,
  FeedbackRequestListFilters,
  FeedbackRequestPatch,
  ReviewRevisionListFilters,
} from "./review.repository.js"
