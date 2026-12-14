import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { selfServiceErrorsHttpMap as errors } from "../self-service.errors.js"
import { employeeErrorsHttpMap as employeeErrors } from "../../employee/employee.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import { EmployeeErrorCode as EmployeeCode } from "@avuny/contracts/employee"
import { MeProfileDtoSchema } from "@avuny/contracts/self-service"
import { SelfServiceErrorCode as Code } from "@avuny/contracts/self-service"
import { RoleErrorCode } from "@avuny/contracts"
import type { SelfServiceCode } from "../self-service.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_SELF_EMPLOYEE_NOT_LINKED: errors.HR_SELF_EMPLOYEE_NOT_LINKED,
  HR_EMPLOYEE_NOT_FOUND: employeeErrors.HR_EMPLOYEE_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  SelfServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getMyProfileRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/me/profile",
    operationId: "getMyProfile",
    tags: ["self-service"],
    summary: "Get the linked employee's own profile",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Profile retrieved", MeProfileDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
      ]),
      404: jsonError("Not found", [
        Code.HR_SELF_EMPLOYEE_NOT_LINKED,
        EmployeeCode.HR_EMPLOYEE_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const result = await service.getMyProfile(user.id, orgId)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "self-service",
    })
  })

  return router
}

export default getMyProfileRoute
