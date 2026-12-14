import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { salesReturnService } from "../deps.js"
import { createSalesReturnRoute } from "./create-sales-return.route.js"
import { listSalesReturnsRoute } from "./list-sales-returns.route.js"
import { getSalesReturnRoute } from "./get-sales-return.route.js"
import { updateSalesReturnRoute } from "./update-sales-return.route.js"
import { deleteSalesReturnRoute } from "./delete-sales-return.route.js"
import { postSalesReturnRoute } from "./post-sales-return.route.js"
import { reverseSalesReturnRoute } from "./reverse-sales-return.route.js"
import { getReturnableDeliveryLinesRoute } from "./get-returnable-delivery-lines.route.js"
import type { RouteDeps } from "./module-routes.types.js"

export const createSalesReturnRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", createSalesReturnRoute(deps))
  router.route("/", listSalesReturnsRoute(deps))
  router.route("/", getSalesReturnRoute(deps))
  router.route("/", updateSalesReturnRoute(deps))
  router.route("/", deleteSalesReturnRoute(deps))
  router.route("/", postSalesReturnRoute(deps))
  router.route("/", reverseSalesReturnRoute(deps))
  router.route("/", getReturnableDeliveryLinesRoute(deps))

  return router
}

export const salesReturnRoutes = createSalesReturnRoutes({ service: salesReturnService, requireAuth })

export default salesReturnRoutes
