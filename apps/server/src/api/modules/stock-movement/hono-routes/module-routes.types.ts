import type { MiddlewareHandler } from "hono"
import type { StockMovementService } from "../stock-movement.types.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: StockMovementService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}

