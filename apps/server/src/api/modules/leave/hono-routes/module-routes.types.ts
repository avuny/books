import type { MiddlewareHandler } from "hono"
import type { LeaveService } from "../leave.types.js"

export interface RouteDeps {
  service: LeaveService
  requireAuth: MiddlewareHandler
}
