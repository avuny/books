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
  HR_CERTIFICATION_NOT_FOUND: errors.HR_CERTIFICATION_NOT_FOUND,
  HR_CERTIFICATION_REFERENCED: errors.HR_CERTIFICATION_REFERENCED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteHrCertificationRoute = ({ certifications, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/certifications/{certificationId}",
    operationId: "deleteHrCertification",
    tags: ["training"],
    summary: "Delete a certification",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), certificationId: z.string().uuid() }),
    },
    responses: {
      204: { description: "Deleted certification" },
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_TRAINING_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_CERTIFICATION_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_CERTIFICATION_REFERENCED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, certificationId } = c.req.valid("param")
    const result = await certifications.remove(user.id, orgId, certificationId)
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

export default deleteHrCertificationRoute
