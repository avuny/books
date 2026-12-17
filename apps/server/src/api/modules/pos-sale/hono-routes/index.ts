import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { posSaleService } from "../deps.js"
import { advancePosSaleRoute } from "./advance-pos-sale.route.js"
import { cancelPosSaleRoute } from "./cancel-pos-sale.route.js"
import { createPosSaleRoute, type PosSaleRouteDeps } from "./create-pos-sale.route.js"
import { readPosSaleRoutes } from "./read-pos-sale.routes.js"

export const createPosSaleRoutes = (deps: PosSaleRouteDeps) => {
  const router = createOpenAPIRouter()
  router.route("/", createPosSaleRoute(deps))
  router.route("/", advancePosSaleRoute(deps))
  router.route("/", cancelPosSaleRoute(deps))
  router.route("/", readPosSaleRoutes(deps))
  return router
}

export const posSaleRoutes = createPosSaleRoutes({ service: posSaleService, requireAuth })

export default posSaleRoutes
