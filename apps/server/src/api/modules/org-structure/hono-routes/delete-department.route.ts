import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { orgStructureErrorsHttpMap as errors } from "../org-structure.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  DeleteDepartmentResponseSchema,
  OrgStructureErrorCode as Code,
} from "@avuny/contracts/org-structure"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_DEPARTMENT_MODULE_DISABLED: errors.HR_DEPARTMENT_MODULE_DISABLED,
  HR_DEPARTMENT_NOT_FOUND: errors.HR_DEPARTMENT_NOT_FOUND,
  HR_DEPARTMENT_REFERENCED: errors.HR_DEPARTMENT_REFERENCED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteDepartmentRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/departments/{departmentId}",
    operationId: "deleteDepartment",
    tags: ["org-structure"],
    summary: "Soft-delete a department (only when nothing references it, R2)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), departmentId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Department deleted", DeleteDepartmentResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_DEPARTMENT_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_DEPARTMENT_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_DEPARTMENT_REFERENCED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, departmentId } = c.req.valid("param")
    const result = await service.deleteDepartment(user.id, orgId, departmentId)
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

export default deleteDepartmentRoute
