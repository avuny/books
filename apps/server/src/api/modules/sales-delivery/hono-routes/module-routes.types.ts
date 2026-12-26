import type { MiddlewareHandler } from "hono"
import type { SalesDeliveryService } from "../sales-delivery.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: SalesDeliveryService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
