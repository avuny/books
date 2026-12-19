import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { performanceErrorMap as errors } from "../performance.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  CreateReviewSchema,
  ReviewDtoSchema,
  PerformanceErrorCode as Code
} from "@avuny/contracts/performance"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_PERFORMANCE_MODULE_DISABLED: errors.HR_PERFORMANCE_MODULE_DISABLED,
  HR_REVIEW_FORBIDDEN: errors.HR_REVIEW_FORBIDDEN,
  HR_REVIEW_CYCLE_NOT_FOUND: errors.HR_REVIEW_CYCLE_NOT_FOUND,
  HR_REVIEW_EMPLOYEE_NOT_FOUND: errors.HR_REVIEW_EMPLOYEE_NOT_FOUND,
  HR_REVIEW_TEMPLATE_NOT_FOUND: errors.HR_REVIEW_TEMPLATE_NOT_FOUND,
  HR_REVIEW_INVALID_STATE: errors.HR_REVIEW_INVALID_STATE,
  HR_REVIEW_TEMPLATE_REQUIRED: errors.HR_REVIEW_TEMPLATE_REQUIRED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createReviewRoute = ({ reviews, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/reviews",
    operationId: "createReview",
    tags: ["performance"],
    summary: "Create a review in the organization",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateReviewSchema } } },
    },
    responses: {
      201: jsonOk("Review created", ReviewDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_PERFORMANCE_MODULE_DISABLED,
        Code.HR_REVIEW_FORBIDDEN,
      ]),
      404: jsonError("Not found", [
        Code.HR_REVIEW_CYCLE_NOT_FOUND,
        Code.HR_REVIEW_EMPLOYEE_NOT_FOUND,
        Code.HR_REVIEW_TEMPLATE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_REVIEW_INVALID_STATE,
        Code.HR_REVIEW_TEMPLATE_REQUIRED,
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
    const result = await reviews.create(user.id, orgId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "performance",
    })
  })

  return router
}

export default createReviewRoute
