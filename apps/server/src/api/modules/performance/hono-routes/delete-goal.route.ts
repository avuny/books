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
  HR_GOAL_NOT_FOUND: errors.HR_GOAL_NOT_FOUND,
  HR_GOAL_INVALID_STATE: errors.HR_GOAL_INVALID_STATE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteGoalRoute = ({ goals, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/goals/{goalId}",
    operationId: "deleteGoal",
    tags: ["performance"],
    summary: "Delete a goal",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), goalId: z.string().uuid() }),
    },
    responses: {
      204: { description: "Deleted goal" },
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_PERFORMANCE_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_GOAL_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_GOAL_INVALID_STATE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, goalId } = c.req.valid("param")
    const result = await goals.remove(user.id, orgId, goalId)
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

export default deleteGoalRoute
