import type { MiddlewareHandler } from "hono"
import type { VendorPaymentService } from "../vendor-payment.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: VendorPaymentService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
