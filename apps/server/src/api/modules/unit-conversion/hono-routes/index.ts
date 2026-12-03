import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { unitConversionService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { listUnitConversionsRoute } from "./list-unit-conversions.route.js"
import { lookupUnitConversionRoute } from "./lookup-unit-conversion.route.js"
import { getUnitConversionRoute } from "./get-unit-conversion.route.js"
import { createUnitConversionRoute } from "./create-unit-conversion.route.js"
import { updateUnitConversionRoute } from "./update-unit-conversion.route.js"
import { deleteUnitConversionRoute } from "./delete-unit-conversion.route.js"

export const createUnitConversionRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", listUnitConversionsRoute(deps))
  // Registered before the `{conversionId}` route so "lookup" is not read as an id.
  router.route("/", lookupUnitConversionRoute(deps))
  router.route("/", getUnitConversionRoute(deps))
  router.route("/", createUnitConversionRoute(deps))
  router.route("/", updateUnitConversionRoute(deps))
  router.route("/", deleteUnitConversionRoute(deps))

  return router
}

export const unitConversionRoutes = createUnitConversionRoutes({
  service: unitConversionService,
  requireAuth,
})

export default unitConversionRoutes
