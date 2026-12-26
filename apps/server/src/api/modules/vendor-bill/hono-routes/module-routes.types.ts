import type { MiddlewareHandler } from "hono"
import type { VendorBillService } from "../vendor-bill.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: VendorBillService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
