import type { MiddlewareHandler } from "hono"
import type { SalesCreditNoteService } from "../sales-credit-note.service.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: SalesCreditNoteService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
