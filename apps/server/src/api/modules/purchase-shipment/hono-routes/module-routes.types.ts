import type { MiddlewareHandler } from "hono"
import type { PurchaseShipmentService } from "../purchase-shipment.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: PurchaseShipmentService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
