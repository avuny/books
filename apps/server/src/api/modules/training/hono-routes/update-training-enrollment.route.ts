import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { trainingErrorMap as errors } from "../training.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  UpdateEnrollmentSchema,
  EnrollmentDtoSchema,
  TrainingErrorCode as Code
} from "@avuny/contracts/training"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_TRAINING_MODULE_DISABLED: errors.HR_TRAINING_MODULE_DISABLED,
  HR_ENROLLMENT_NOT_FOUND: errors.HR_ENROLLMENT_NOT_FOUND,
  HR_ENROLLMENT_INVALID_STATE: errors.HR_ENROLLMENT_INVALID_STATE,
  HR_TRAINING_SESSION_FULL: errors.HR_TRAINING_SESSION_FULL,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateTrainingEnrollmentRoute = ({ enrollments, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/hr/training/enrollments/{enrollmentId}",
    operationId: "updateTrainingEnrollment",
    tags: ["training"],
    summary: "Update a training enrollment",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), enrollmentId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateEnrollmentSchema } } },
    },
    responses: {
      200: jsonOk("Enrollment updated", EnrollmentDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_TRAINING_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_ENROLLMENT_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_ENROLLMENT_INVALID_STATE,
        Code.HR_TRAINING_SESSION_FULL,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, enrollmentId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await enrollments.update(user.id, orgId, enrollmentId, body)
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

export default updateTrainingEnrollmentRoute
