import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { orgStructureErrorsHttpMap as errors } from "../org-structure.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  CreateGradeSchema,
  GradeDtoSchema,
  OrgStructureErrorCode as Code,
} from "@avuny/contracts/org-structure"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_GRADE_MODULE_DISABLED: errors.HR_GRADE_MODULE_DISABLED,
  HR_GRADE_CODE_CONFLICT: errors.HR_GRADE_CODE_CONFLICT,
  HR_GRADE_INVALID_BAND: errors.HR_GRADE_INVALID_BAND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createGradeRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/grades",
    operationId: "createGrade",
    tags: ["org-structure"],
    summary: "Create a grade in the organization (starts as ACTIVE; salary band is sensitive)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateGradeSchema } } },
    },
    responses: {
      201: jsonOk("Grade created", GradeDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_GRADE_MODULE_DISABLED,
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
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.createGrade(user.id, orgId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "org-structure",
    })
  })

  return router
}

export default createGradeRoute
