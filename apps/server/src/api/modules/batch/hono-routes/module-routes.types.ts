import type { MiddlewareHandler } from "hono"
import type { BatchService } from "../batch.types.js"
import type { RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: BatchService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
