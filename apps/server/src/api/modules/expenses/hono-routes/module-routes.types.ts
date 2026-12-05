import type { MiddlewareHandler } from "hono"
import type { ExpensesService } from "../expenses.types.js"

export interface RouteDeps {
  service: ExpensesService
  requireAuth: MiddlewareHandler
}
