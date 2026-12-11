import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { trainingErrorMap as errors } from "../training.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  EnrollmentDtoSchema,
  TrainingErrorCode as Code
} from "@avuny/contracts/training"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_ENROLLMENT_NOT_FOUND: errors.HR_ENROLLMENT_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getTrainingEnrollmentRoute = ({ enrollments, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/training/enrollments/{enrollmentId}",
    operationId: "getTrainingEnrollment",
    tags: ["training"],
    summary: "Get a training enrollment",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), enrollmentId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Enrollment retrieved", EnrollmentDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
      ]),
      404: jsonError("Not found", [
        Code.HR_ENROLLMENT_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, enrollmentId } = c.req.valid("param")
    const result = await enrollments.get(user.id, orgId, enrollmentId)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "training",
    })
  })

  return router
}

export default getTrainingEnrollmentRoute
