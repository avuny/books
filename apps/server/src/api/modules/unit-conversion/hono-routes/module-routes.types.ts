import type { MiddlewareHandler } from "hono"
import type { UnitConversionService } from "../unit-conversion.types.js"
import type { PermissionKey } from "../../role/role.types.js"

export interface RouteDeps {
  service: UnitConversionService
  requireAuth: MiddlewareHandler
  requirePermission?: (key: PermissionKey) => MiddlewareHandler
}
