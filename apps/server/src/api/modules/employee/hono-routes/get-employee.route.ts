import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { employeeErrorsHttpMap as errors } from "../employee.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  EmployeeDtoSchema,
  EmployeeErrorCode as Code,
} from "@avuny/contracts/employee"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_EMPLOYEE_NOT_FOUND: errors.HR_EMPLOYEE_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getEmployeeRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/employees/{employeeId}",
    operationId: "getEmployee",
    tags: ["employee"],
    summary:
      "Get one employee (sensitive fields masked without read_sensitive:employee)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), employeeId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Employee retrieved", EmployeeDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.HR_EMPLOYEE_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, employeeId } = c.req.valid("param")
    const result = await service.get(user.id, orgId, employeeId)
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

export default getEmployeeRoute
