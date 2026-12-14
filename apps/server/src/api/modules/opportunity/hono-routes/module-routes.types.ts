import type { MiddlewareHandler } from "hono"
import type { OpportunityService } from "../opportunity.types.js"

export interface RouteDeps {
  service: OpportunityService
  requireAuth: MiddlewareHandler
}
