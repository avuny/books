import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { performanceErrorMap as errors } from "../performance.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ReviewTemplateDtoSchema,
  PerformanceErrorCode as Code
} from "@avuny/contracts/performance"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_REVIEW_CYCLE_NOT_FOUND: errors.HR_REVIEW_CYCLE_NOT_FOUND,
  HR_REVIEW_TEMPLATE_NOT_FOUND: errors.HR_REVIEW_TEMPLATE_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getReviewTemplateRoute = ({ cycles, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/reviews/cycles/{cycleId}/templates/{templateId}",
    operationId: "getReviewTemplate",
    tags: ["performance"],
    summary: "Get a review template",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), cycleId: z.string().uuid(), templateId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Review template retrieved", ReviewTemplateDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
      ]),
      404: jsonError("Not found", [
        Code.HR_REVIEW_CYCLE_NOT_FOUND,
        Code.HR_REVIEW_TEMPLATE_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, cycleId, templateId } = c.req.valid("param")
    const result = await cycles.getTemplate(user.id, orgId, cycleId, templateId)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "performance",
    })
  })

  return router
}

export default getReviewTemplateRoute
