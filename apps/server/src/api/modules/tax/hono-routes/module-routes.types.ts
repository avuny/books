import type { MiddlewareHandler } from "hono"
import type { TaxService } from "../tax.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: TaxService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
