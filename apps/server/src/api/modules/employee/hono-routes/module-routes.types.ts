import type { MiddlewareHandler } from "hono"
import type { EmployeeService } from "../employee.types.js"

export interface RouteDeps {
  service: EmployeeService
  requireAuth: MiddlewareHandler
}
