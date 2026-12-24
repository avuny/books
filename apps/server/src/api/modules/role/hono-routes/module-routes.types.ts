import type { MiddlewareHandler } from "hono"
import type { RoleService } from "../role.types.js"
import type { type RequirePermission } from "../role.middleware.js"

export interface RouteDeps {
  service: RoleService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}

