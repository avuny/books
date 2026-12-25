import type { MiddlewareHandler } from "hono"
import type { AccountingService } from "../accounting.types.js"
import { type RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: AccountingService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
