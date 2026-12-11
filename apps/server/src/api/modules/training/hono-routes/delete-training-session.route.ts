import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { trainingErrorMap as errors } from "../training.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  TrainingErrorCode as Code
} from "@avuny/contracts/training"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_TRAINING_MODULE_DISABLED: errors.HR_TRAINING_MODULE_DISABLED,
  HR_TRAINING_SESSION_NOT_FOUND: errors.HR_TRAINING_SESSION_NOT_FOUND,
  HR_TRAINING_SESSION_REFERENCED: errors.HR_TRAINING_SESSION_REFERENCED,
  HR_TRAINING_SESSION_INVALID_STATE: errors.HR_TRAINING_SESSION_INVALID_STATE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteTrainingSessionRoute = ({ sessions, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/training/sessions/{sessionId}",
    operationId: "deleteTrainingSession",
    tags: ["training"],
    summary: "Delete a training session",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), sessionId: z.string().uuid() }),
    },
    responses: {
      204: { description: "Deleted session" },
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_TRAINING_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_TRAINING_SESSION_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_TRAINING_SESSION_REFERENCED,
        Code.HR_TRAINING_SESSION_INVALID_STATE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, sessionId } = c.req.valid("param")
    const result = await sessions.remove(user.id, orgId, sessionId)
    if (!result.success) {
      return handleResult({
        c,
        result,
        successStatus: 200,
        errorMap,
        errorTrans,
        moduleName: "training",
      })
    }
    // 204 carries no body: handleResult always emits
    // { success, data }, and a Response with status 204 cannot
    // have a body (sign-out precedent: c.body(null, 204)).
    return c.body(null, 204)
  })

  return router
}

export default deleteTrainingSessionRoute
