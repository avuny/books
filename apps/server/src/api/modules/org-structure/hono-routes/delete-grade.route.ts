import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { orgStructureErrorsHttpMap as errors } from "../org-structure.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  DeleteGradeResponseSchema,
  OrgStructureErrorCode as Code,
} from "@avuny/contracts/org-structure"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_GRADE_MODULE_DISABLED: errors.HR_GRADE_MODULE_DISABLED,
  HR_GRADE_NOT_FOUND: errors.HR_GRADE_NOT_FOUND,
  HR_GRADE_REFERENCED: errors.HR_GRADE_REFERENCED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteGradeRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/grades/{gradeId}",
    operationId: "deleteGrade",
    tags: ["org-structure"],
    summary: "Soft-delete a grade (only when no position uses it, R2)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), gradeId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Grade deleted", DeleteGradeResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_GRADE_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_GRADE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_GRADE_REFERENCED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, gradeId } = c.req.valid("param")
    const result = await service.deleteGrade(user.id, orgId, gradeId)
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

export default deleteGradeRoute
