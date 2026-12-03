import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { employeeErrorsHttpMap as errors } from "../employee.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  DeleteEmployeeResponseSchema,
  EmployeeErrorCode as Code,
} from "@avuny/contracts/employee"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_EMPLOYEE_MODULE_DISABLED: errors.HR_EMPLOYEE_MODULE_DISABLED,
  HR_EMPLOYEE_NOT_FOUND: errors.HR_EMPLOYEE_NOT_FOUND,
  HR_EMPLOYEE_DELETE_NOT_ALLOWED: errors.HR_EMPLOYEE_DELETE_NOT_ALLOWED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteEmployeeRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/employees/{employeeId}",
    operationId: "deleteEmployee",
    tags: ["employee"],
    summary:
      "Soft-delete an employee (only DRAFT with no job history, SPEC §5)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), employeeId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Employee deleted", DeleteEmployeeResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_EMPLOYEE_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [Code.HR_EMPLOYEE_NOT_FOUND]),
      409: jsonError("Conflict", [Code.HR_EMPLOYEE_DELETE_NOT_ALLOWED]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, employeeId } = c.req.valid("param")
    const result = await service.delete(user.id, orgId, employeeId)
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

export default deleteEmployeeRoute
