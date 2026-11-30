import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { syncService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { postMutationsRoute } from "./post-mutations.route.js"
import { pullRoute } from "./pull.route.js"
import { getSyncStatusRoute } from "./get-sync-status.route.js"

export const createSyncRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", postMutationsRoute(deps))
  router.route("/", pullRoute(deps))
  router.route("/", getSyncStatusRoute(deps))

  return router
}

export const syncRoutes = createSyncRoutes({
  service: syncService,
  requireAuth,
})

export default syncRoutes
