import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { orgStructureErrorsHttpMap as errors } from "../org-structure.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  UpdateGradeSchema,
  GradeDtoSchema,
  OrgStructureErrorCode as Code,
} from "@avuny/contracts/org-structure"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_GRADE_MODULE_DISABLED: errors.HR_GRADE_MODULE_DISABLED,
  HR_GRADE_NOT_FOUND: errors.HR_GRADE_NOT_FOUND,
  HR_GRADE_CODE_CONFLICT: errors.HR_GRADE_CODE_CONFLICT,
  HR_GRADE_INVALID_BAND: errors.HR_GRADE_INVALID_BAND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateGradeRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/hr/grades/{gradeId}",
    operationId: "updateGrade",
    tags: ["org-structure"],
    summary: "Update a grade",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), gradeId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateGradeSchema } } },
    },
    responses: {
      200: jsonOk("Grade updated", GradeDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_GRADE_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_GRADE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_GRADE_CODE_CONFLICT,
      ]),
      422: jsonError("Unprocessable entity", [
        Code.HR_GRADE_INVALID_BAND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, gradeId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.updateGrade(user.id, orgId, gradeId, body)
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

export default updateGradeRoute
