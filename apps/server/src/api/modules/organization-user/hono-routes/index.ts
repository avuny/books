import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { organizationUserService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { organizationUserListRoute } from "./organization-user-list.route.js"
import { updateOrganizationUserRoute } from "./update-organization-user.route.js"
import { setOrganizationUserStatusRoute } from "./set-organization-user-status.route.js"
import { removeOrganizationUserRoute } from "./remove-organization-user.route.js"
import { transferOrganizationOwnershipRoute } from "./transfer-organization-ownership.route.js"
import { myOrganizationListRoute } from "./my-organization-list.route.js"
import { touchOrganizationMembershipRoute } from "./touch-organization-membership.route.js"
import { getMyPosPinStatusRoute } from "./get-my-pos-pin-status.route.js"
import { enrollMyPosPinRoute } from "./enroll-my-pos-pin.route.js"
import { changeMyPosPinRoute } from "./change-my-pos-pin.route.js"
import { getMemberPosPinStatusRoute } from "./get-member-pos-pin-status.route.js"
import { setPosPinEligibilityRoute } from "./set-pos-pin-eligibility.route.js"
import { resetMemberPosPinRoute } from "./reset-member-pos-pin.route.js"
import { revokeMemberPosPinRoute } from "./revoke-member-pos-pin.route.js"

export const createOrganizationUserRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", organizationUserListRoute(deps))
  router.route("/", updateOrganizationUserRoute(deps))
  router.route("/", setOrganizationUserStatusRoute(deps))
  router.route("/", removeOrganizationUserRoute(deps))
  router.route("/", transferOrganizationOwnershipRoute(deps))
  router.route("/", myOrganizationListRoute(deps))
  router.route("/", touchOrganizationMembershipRoute(deps))
  router.route("/", getMyPosPinStatusRoute(deps))
  router.route("/", enrollMyPosPinRoute(deps))
  router.route("/", changeMyPosPinRoute(deps))
  router.route("/", getMemberPosPinStatusRoute(deps))
  router.route("/", setPosPinEligibilityRoute(deps))
  router.route("/", resetMemberPosPinRoute(deps))
  router.route("/", revokeMemberPosPinRoute(deps))

  return router
}

export const organizationUserRoutes = createOrganizationUserRoutes({
  service: organizationUserService,
  requireAuth,
})

export default organizationUserRoutes
