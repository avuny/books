import type { MiddlewareHandler } from "hono"
import type { PermissionKey } from "@avuny/contracts"
import type { DataExchangeService } from "../data-exchange.service.js"

export interface RouteDeps {
  service: DataExchangeService
  requireAuth: MiddlewareHandler
  requirePermission?: (permission: PermissionKey) => MiddlewareHandler
}
