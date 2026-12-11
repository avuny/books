import { createOpenAPIRouter } from "@avuny/hono"
import { getAssignedApplicationRoute } from "./get-assigned-application.route.js"
import type { RouteDeps } from "../../item/hono-routes/module-routes.types.js"

export const businessApplicationRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()
  router.route("/", getAssignedApplicationRoute(deps))
  return router
}
