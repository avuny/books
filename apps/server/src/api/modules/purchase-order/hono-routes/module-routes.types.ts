import type { MiddlewareHandler } from "hono"
import type { PurchaseOrderService } from "../purchase-order.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: PurchaseOrderService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
