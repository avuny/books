import type { MiddlewareHandler } from "hono"
import type { SalesReturnService } from "../sales-return.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: SalesReturnService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
