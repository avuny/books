import type { MiddlewareHandler } from "hono"
import type { SelfServiceService } from "../self-service.types.js"

export interface RouteDeps {
  service: SelfServiceService
  requireAuth: MiddlewareHandler
}
