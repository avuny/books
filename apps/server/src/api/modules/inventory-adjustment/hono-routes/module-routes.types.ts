import type { MiddlewareHandler } from "hono"
import type { InventoryAdjustmentService } from "../inventory-adjustment.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: InventoryAdjustmentService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
