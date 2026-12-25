import type { MiddlewareHandler } from "hono"
import type { PaymentTermService } from "../payment-term.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: PaymentTermService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
