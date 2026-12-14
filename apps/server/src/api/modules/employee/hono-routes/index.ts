import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { employeeService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { createEmployeeRoute } from "./create-employee.route.js"
import { listEmployeesRoute } from "./list-employees.route.js"
import { employeeOptionsRoute } from "./employee-options.route.js"
import { getEmployeeRoute } from "./get-employee.route.js"
import { updateEmployeeRoute } from "./update-employee.route.js"
import { deleteEmployeeRoute } from "./delete-employee.route.js"
import { terminateEmployeeRoute } from "./terminate-employee.route.js"

export const createEmployeeRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  // The static /options path is registered before the parameterized
  // /{employeeId} paths so it can never be shadowed by them.
  router.route("/", listEmployeesRoute(deps))
  router.route("/", employeeOptionsRoute(deps))
  router.route("/", createEmployeeRoute(deps))
  router.route("/", getEmployeeRoute(deps))
  router.route("/", updateEmployeeRoute(deps))
  router.route("/", deleteEmployeeRoute(deps))
  router.route("/", terminateEmployeeRoute(deps))

  return router
}

export const employeeRoutes = createEmployeeRoutes({
  service: employeeService,
  requireAuth,
})

export default employeeRoutes
