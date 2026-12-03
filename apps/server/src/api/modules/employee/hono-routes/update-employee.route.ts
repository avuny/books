import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { employeeErrorsHttpMap as errors } from "../employee.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  UpdateEmployeeSchema,
  EmployeeDtoSchema,
  EmployeeErrorCode as Code,
} from "@avuny/contracts/employee"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_EMPLOYEE_MODULE_DISABLED: errors.HR_EMPLOYEE_MODULE_DISABLED,
  HR_EMPLOYEE_NOT_FOUND: errors.HR_EMPLOYEE_NOT_FOUND,
  HR_EMPLOYEE_INVALID_TRANSITION: errors.HR_EMPLOYEE_INVALID_TRANSITION,
  HR_EMPLOYEE_MANAGER_NOT_FOUND: errors.HR_EMPLOYEE_MANAGER_NOT_FOUND,
  HR_EMPLOYEE_MANAGER_CYCLE: errors.HR_EMPLOYEE_MANAGER_CYCLE,
  HR_EMPLOYEE_PARTY_NOT_FOUND: errors.HR_EMPLOYEE_PARTY_NOT_FOUND,
  HR_EMPLOYEE_PARTY_ROLE_NOT_ACTIVE:
    errors.HR_EMPLOYEE_PARTY_ROLE_NOT_ACTIVE,
  HR_EMPLOYEE_USER_ALREADY_LINKED: errors.HR_EMPLOYEE_USER_ALREADY_LINKED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateEmployeeRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/hr/employees/{employeeId}",
    operationId: "updateEmployee",
    tags: ["employee"],
    summary:
      "Update an employee (D-EMP-6: status IS allowed here for activate/suspend; never TERMINATED or ON_LEAVE)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), employeeId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateEmployeeSchema } } },
    },
    responses: {
      200: jsonOk("Employee updated", EmployeeDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_EMPLOYEE_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_EMPLOYEE_NOT_FOUND,
        Code.HR_EMPLOYEE_MANAGER_NOT_FOUND,
        Code.HR_EMPLOYEE_PARTY_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_EMPLOYEE_INVALID_TRANSITION,
        Code.HR_EMPLOYEE_MANAGER_CYCLE,
        Code.HR_EMPLOYEE_USER_ALREADY_LINKED,
      ]),
      422: jsonError("Unprocessable entity", [
        Code.HR_EMPLOYEE_PARTY_ROLE_NOT_ACTIVE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, employeeId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.update(user.id, orgId, employeeId, body)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "employee",
    })
  })

  return router
}

export default updateEmployeeRoute
