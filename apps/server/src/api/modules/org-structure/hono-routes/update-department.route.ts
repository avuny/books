import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { orgStructureErrorsHttpMap as errors } from "../org-structure.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  UpdateDepartmentSchema,
  DepartmentDtoSchema,
  OrgStructureErrorCode as Code,
} from "@avuny/contracts/org-structure"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_DEPARTMENT_MODULE_DISABLED: errors.HR_DEPARTMENT_MODULE_DISABLED,
  HR_DEPARTMENT_NOT_FOUND: errors.HR_DEPARTMENT_NOT_FOUND,
  HR_DEPARTMENT_PARENT_NOT_FOUND: errors.HR_DEPARTMENT_PARENT_NOT_FOUND,
  HR_DEPARTMENT_HEAD_NOT_FOUND: errors.HR_DEPARTMENT_HEAD_NOT_FOUND,
  HR_DEPARTMENT_CYCLE: errors.HR_DEPARTMENT_CYCLE,
  HR_DEPARTMENT_CODE_CONFLICT: errors.HR_DEPARTMENT_CODE_CONFLICT,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateDepartmentRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/hr/departments/{departmentId}",
    operationId: "updateDepartment",
    tags: ["org-structure"],
    summary: "Update a department (parent changes must not create a cycle, R1)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), departmentId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateDepartmentSchema } } },
    },
    responses: {
      200: jsonOk("Department updated", DepartmentDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_DEPARTMENT_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_DEPARTMENT_NOT_FOUND,
        Code.HR_DEPARTMENT_PARENT_NOT_FOUND,
        Code.HR_DEPARTMENT_HEAD_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_DEPARTMENT_CYCLE,
        Code.HR_DEPARTMENT_CODE_CONFLICT,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, departmentId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.updateDepartment(user.id, orgId, departmentId, body)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "org-structure",
    })
  })

  return router
}

export default updateDepartmentRoute
