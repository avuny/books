import type { MiddlewareHandler } from "hono"
import type { OrgStructureService } from "../org-structure.types.js"

export interface RouteDeps {
  service: OrgStructureService
  requireAuth: MiddlewareHandler
}
