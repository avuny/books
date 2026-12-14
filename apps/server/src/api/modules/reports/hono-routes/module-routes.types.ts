import type { MiddlewareHandler } from "hono"
import type { ReportsService } from "../reports.types.js"

export interface RouteDeps {
  reports: ReportsService
  requireAuth: MiddlewareHandler
}
