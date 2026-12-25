import type { MiddlewareHandler } from "hono"
import type { SalesInvoiceService } from "../sales-invoice.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: SalesInvoiceService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
