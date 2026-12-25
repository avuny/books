import type { MiddlewareHandler } from "hono"
import type { UnitCollectionService } from "../unit-collection.types.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: UnitCollectionService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}

