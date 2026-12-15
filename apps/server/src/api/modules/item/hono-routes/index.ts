import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { itemService, itemUnitMigrationService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { listItemsRoute } from "./list-items.route.js"
import { itemOptionsRoute } from "./item-options.route.js"
import { lookupItemRoute } from "./lookup-item.route.js"
import { itemSaleOptionsRoute } from "./item-sale-options.route.js"
import { itemUnitsRoute } from "./item-units.route.js"
import { getItemRoute } from "./get-item.route.js"
import { createItemRoute } from "./create-item.route.js"
import { updateItemRoute } from "./update-item.route.js"
import { deleteItemRoute } from "./delete-item.route.js"
import { unitMigrationRoutes } from "./unit-migration.route.js"

export const createItemRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", listItemsRoute(deps))
  router.route("/", itemOptionsRoute(deps))
  // lookup before get: "/items/lookup" must not be read as an item id.
  router.route("/", lookupItemRoute(deps))
  router.route("/", itemSaleOptionsRoute(deps))
  router.route("/", itemUnitsRoute(deps))
  router.route("/", getItemRoute(deps))
  router.route("/", createItemRoute(deps))
  router.route("/", updateItemRoute(deps))
  router.route("/", deleteItemRoute(deps))
  router.route("/", unitMigrationRoutes({ ...deps, migration: deps.migration ?? itemUnitMigrationService }))

  return router
}

export const itemRoutes = createItemRoutes({
  service: itemService,
  migration: itemUnitMigrationService,
  requireAuth,
})

export default itemRoutes
