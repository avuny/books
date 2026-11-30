import type { MiddlewareHandler } from "hono"
import type { LeadService } from "../lead.types.js"

export interface RouteDeps {
  service: LeadService
  requireAuth: MiddlewareHandler
}
