import type { MiddlewareHandler } from "hono"
import type { PurchaseReceiptService } from "../purchase-receipt.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: PurchaseReceiptService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
