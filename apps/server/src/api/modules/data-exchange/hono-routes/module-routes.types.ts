import type { MiddlewareHandler } from "hono"
import type { DataExchangeService } from "../data-exchange.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: DataExchangeService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
