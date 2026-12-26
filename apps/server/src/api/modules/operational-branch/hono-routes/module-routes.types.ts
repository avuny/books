import type { MiddlewareHandler } from "hono"
import type { OperationalBranchService } from "../operational-branch.types.js"

export interface RouteDeps {
  service: OperationalBranchService
  requireAuth: MiddlewareHandler
}
