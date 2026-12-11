import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { requirePermission } from "../../role/role.middleware.js"
import { getAssignedApplicationRoute } from "./get-assigned-application.route.js"

/**
 * The tenant read of an organization's assigned Business Application (#1269). Mounted by
 * `scripts/generate-routes.ts` at `/businessApplications`, so the route's own path carries only
 * `/organizations/{orgId}`.
 */
export const createBusinessApplicationRoutes = (
  deps: {
    requireAuth?: typeof requireAuth
    requirePermission?: typeof requirePermission
  } = {}
) => {
  const router = createOpenAPIRouter()
  router.route("/", getAssignedApplicationRoute(deps))
  return router
}

export const businessApplicationRoutes = createBusinessApplicationRoutes()
export default businessApplicationRoutes
