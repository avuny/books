import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { selfServiceService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { getMeHomeRoute } from "./get-me-home.route.js"
import { getMyLeaveRoute } from "./get-my-leave.route.js"
import { createMyLeaveRequestRoute } from "./create-my-leave-request.route.js"
import { getMyAttendanceRoute } from "./get-my-attendance.route.js"
import { clockInForMeRoute } from "./clock-in-for-me.route.js"
import { clockOutForMeRoute } from "./clock-out-for-me.route.js"
import { getMyExpensesRoute } from "./get-my-expenses.route.js"
import { getMyProfileRoute } from "./get-my-profile.route.js"
import { createProfileChangeRequestRoute } from "./create-profile-change-request.route.js"
import { listProfileChangeRequestsRoute } from "./list-profile-change-requests.route.js"
import { getProfileChangeRequestRoute } from "./get-profile-change-request.route.js"
import { decideProfileChangeRequestRoute } from "./decide-profile-change-request.route.js"

export const createSelfServiceRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", getMeHomeRoute(deps))
  router.route("/", getMyLeaveRoute(deps))
  router.route("/", createMyLeaveRequestRoute(deps))
  router.route("/", getMyAttendanceRoute(deps))
  router.route("/", clockInForMeRoute(deps))
  router.route("/", clockOutForMeRoute(deps))
  router.route("/", getMyExpensesRoute(deps))
  router.route("/", getMyProfileRoute(deps))
  router.route("/", createProfileChangeRequestRoute(deps))
  router.route("/", listProfileChangeRequestsRoute(deps))
  router.route("/", getProfileChangeRequestRoute(deps))
  router.route("/", decideProfileChangeRequestRoute(deps))

  return router
}

export const selfServiceRoutes = createSelfServiceRoutes({
  service: selfServiceService,
  requireAuth,
})

export default selfServiceRoutes
