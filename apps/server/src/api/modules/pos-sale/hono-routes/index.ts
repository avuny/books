import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { posSaleService } from "../deps.js"
import { createPosSaleRoute, type PosSaleRouteDeps } from "./create-pos-sale.route.js"

export const createPosSaleRoutes = (deps: PosSaleRouteDeps) => {
  const router = createOpenAPIRouter()
  router.route("/", createPosSaleRoute(deps))
  return router
}

export const posSaleRoutes = createPosSaleRoutes({ service: posSaleService, requireAuth })

export default posSaleRoutes
