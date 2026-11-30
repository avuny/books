import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { activityService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { createActivityRoute } from "./create-activity.route.js"
import { listActivitiesRoute } from "./list-activities.route.js"
import { activityOptionsRoute } from "./activity-options.route.js"
import { followUpsReportRoute } from "./follow-ups-report.route.js"
import { getActivityRoute } from "./get-activity.route.js"
import { updateActivityRoute } from "./update-activity.route.js"
import { deleteActivityRoute } from "./delete-activity.route.js"
import { completeActivityRoute } from "./complete-activity.route.js"
import { cancelActivityRoute } from "./cancel-activity.route.js"

export const createActivityRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  // The static /options and /reports/* paths are registered before the
  // parameterized /{activityId} paths so they can never be shadowed by them.
  router.route("/", listActivitiesRoute(deps))
  router.route("/", activityOptionsRoute(deps))
  router.route("/", followUpsReportRoute(deps))
  router.route("/", createActivityRoute(deps))
  router.route("/", getActivityRoute(deps))
  router.route("/", updateActivityRoute(deps))
  router.route("/", deleteActivityRoute(deps))
  router.route("/", completeActivityRoute(deps))
  router.route("/", cancelActivityRoute(deps))

  return router
}

export const activityRoutes = createActivityRoutes({
  service: activityService,
  requireAuth,
})

export default activityRoutes
