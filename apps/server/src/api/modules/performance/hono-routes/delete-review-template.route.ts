import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { performanceErrorMap as errors } from "../performance.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  PerformanceErrorCode as Code
} from "@avuny/contracts/performance"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_PERFORMANCE_MODULE_DISABLED: errors.HR_PERFORMANCE_MODULE_DISABLED,
  HR_REVIEW_CYCLE_NOT_FOUND: errors.HR_REVIEW_CYCLE_NOT_FOUND,
  HR_REVIEW_TEMPLATE_NOT_FOUND: errors.HR_REVIEW_TEMPLATE_NOT_FOUND,
  HR_REVIEW_TEMPLATE_INVALID_STATE: errors.HR_REVIEW_TEMPLATE_INVALID_STATE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteReviewTemplateRoute = ({ cycles, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/reviews/cycles/{cycleId}/templates/{templateId}",
    operationId: "deleteReviewTemplate",
    tags: ["performance"],
    summary: "Delete a review template",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), cycleId: z.string().uuid(), templateId: z.string().uuid() }),
    },
    responses: {
      204: { description: "Deleted review template" },
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_PERFORMANCE_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_REVIEW_CYCLE_NOT_FOUND,
        Code.HR_REVIEW_TEMPLATE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_REVIEW_TEMPLATE_INVALID_STATE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, cycleId, templateId } = c.req.valid("param")
    const result = await cycles.removeTemplate(user.id, orgId, cycleId, templateId)
    if (!result.success) {
      return handleResult({
        c,
        result,
        successStatus: 200,
        errorMap,
        errorTrans,
        moduleName: "performance",
      })
    }
    // 204 carries no body: handleResult always emits
    // { success, data }, and a Response with status 204 cannot
    // have a body (sign-out precedent: c.body(null, 204)).
    return c.body(null, 204)
  })

  return router
}

export default deleteReviewTemplateRoute
