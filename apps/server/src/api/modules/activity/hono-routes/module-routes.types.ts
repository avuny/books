import type { MiddlewareHandler } from "hono"
import type { ActivityService } from "../activity.types.js"

export interface RouteDeps {
  service: ActivityService
  requireAuth: MiddlewareHandler
}
