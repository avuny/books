import type { MiddlewareHandler } from "hono"
import type { SyncService } from "../sync.types.js"

export interface RouteDeps {
  service: SyncService
  requireAuth: MiddlewareHandler
}
