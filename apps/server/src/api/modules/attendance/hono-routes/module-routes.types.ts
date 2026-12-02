import type { MiddlewareHandler } from "hono"
import type { AttendanceService } from "../attendance.types.js"

export interface RouteDeps {
  service: AttendanceService
  requireAuth: MiddlewareHandler
}
