import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import {
  getGoalService,
  getReviewCycleService,
  getReviewService,
} from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { createGoalRoute } from "./create-goal.route.js"
import { listGoalsRoute } from "./list-goals.route.js"
import { listMyGoalsRoute } from "./list-my-goals.route.js"
import { getGoalRoute } from "./get-goal.route.js"
import { updateGoalRoute } from "./update-goal.route.js"
import { deleteGoalRoute } from "./delete-goal.route.js"
import { createReviewCycleRoute } from "./create-review-cycle.route.js"
import { listReviewCyclesRoute } from "./list-review-cycles.route.js"
import { getReviewCycleRoute } from "./get-review-cycle.route.js"
import { updateReviewCycleRoute } from "./update-review-cycle.route.js"
import { deleteReviewCycleRoute } from "./delete-review-cycle.route.js"
import { closeReviewCycleRoute } from "./close-review-cycle.route.js"
import { createReviewTemplateRoute } from "./create-review-template.route.js"
import { listReviewTemplatesRoute } from "./list-review-templates.route.js"
import { getReviewTemplateRoute } from "./get-review-template.route.js"
import { updateReviewTemplateRoute } from "./update-review-template.route.js"
import { deleteReviewTemplateRoute } from "./delete-review-template.route.js"
import { createReviewRoute } from "./create-review.route.js"
import { listReviewsRoute } from "./list-reviews.route.js"
import { getReviewRoute } from "./get-review.route.js"
import { updateReviewRoute } from "./update-review.route.js"
import { deleteReviewRoute } from "./delete-review.route.js"
import { closeReviewRoute } from "./close-review.route.js"
import { listReviewRevisionsRoute } from "./list-review-revisions.route.js"
import { createFeedbackRequestRoute } from "./create-feedback-request.route.js"
import { listFeedbackRequestsRoute } from "./list-feedback-requests.route.js"
import { getFeedbackRequestRoute } from "./get-feedback-request.route.js"
import { updateFeedbackRequestRoute } from "./update-feedback-request.route.js"
import { deleteFeedbackRequestRoute } from "./delete-feedback-request.route.js"

export const createPerformanceRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", createGoalRoute(deps))
  router.route("/", listGoalsRoute(deps))
  // my-goals is a static segment under the goals collection: it must
  // register BEFORE getGoal, or /{goalId} would swallow it (onboarding
  // my-tasks precedent; the int test proves the ordering).
  router.route("/", listMyGoalsRoute(deps))
  router.route("/", getGoalRoute(deps))
  router.route("/", updateGoalRoute(deps))
  router.route("/", deleteGoalRoute(deps))
  router.route("/", createReviewCycleRoute(deps))
  router.route("/", listReviewCyclesRoute(deps))
  router.route("/", getReviewCycleRoute(deps))
  router.route("/", updateReviewCycleRoute(deps))
  router.route("/", deleteReviewCycleRoute(deps))
  router.route("/", closeReviewCycleRoute(deps))
  router.route("/", createReviewTemplateRoute(deps))
  router.route("/", listReviewTemplatesRoute(deps))
  router.route("/", getReviewTemplateRoute(deps))
  router.route("/", updateReviewTemplateRoute(deps))
  router.route("/", deleteReviewTemplateRoute(deps))
  router.route("/", createReviewRoute(deps))
  router.route("/", listReviewsRoute(deps))
  router.route("/", getReviewRoute(deps))
  router.route("/", updateReviewRoute(deps))
  router.route("/", deleteReviewRoute(deps))
  router.route("/", closeReviewRoute(deps))
  router.route("/", listReviewRevisionsRoute(deps))
  router.route("/", createFeedbackRequestRoute(deps))
  router.route("/", listFeedbackRequestsRoute(deps))
  router.route("/", getFeedbackRequestRoute(deps))
  router.route("/", updateFeedbackRequestRoute(deps))
  router.route("/", deleteFeedbackRequestRoute(deps))

  return router
}

export const performanceRoutes = createPerformanceRoutes({
  goals: getGoalService(),
  cycles: getReviewCycleService(),
  reviews: getReviewService(),
  requireAuth,
})

export default performanceRoutes
