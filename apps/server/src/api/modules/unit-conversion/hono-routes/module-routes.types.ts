import type { MiddlewareHandler } from "hono"
import type { UnitConversionService } from "../unit-conversion.types.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: UnitConversionService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
