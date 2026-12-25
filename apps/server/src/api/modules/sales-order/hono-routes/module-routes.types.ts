import type { MiddlewareHandler } from "hono"
import type { SalesOrderService } from "../sales-order.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: SalesOrderService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
