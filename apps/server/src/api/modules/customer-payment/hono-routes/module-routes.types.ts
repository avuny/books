import type { MiddlewareHandler } from "hono"
import type { CustomerPaymentService } from "../customer-payment.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: CustomerPaymentService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
