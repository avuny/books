import type { MiddlewareHandler } from "hono"
import type { InventoryTransferService } from "../inventory-transfer.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: InventoryTransferService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
