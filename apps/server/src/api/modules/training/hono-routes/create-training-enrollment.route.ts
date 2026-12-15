import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { trainingErrorMap as errors } from "../training.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  CreateEnrollmentSchema,
  EnrollmentDtoSchema,
  TrainingErrorCode as Code
} from "@avuny/contracts/training"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_TRAINING_MODULE_DISABLED: errors.HR_TRAINING_MODULE_DISABLED,
  HR_ENROLLMENT_FORBIDDEN: errors.HR_ENROLLMENT_FORBIDDEN,
  HR_ENROLLMENT_EMPLOYEE_NOT_FOUND: errors.HR_ENROLLMENT_EMPLOYEE_NOT_FOUND,
  HR_ENROLLMENT_SESSION_NOT_FOUND: errors.HR_ENROLLMENT_SESSION_NOT_FOUND,
  HR_ENROLLMENT_EMPLOYEE_INACTIVE: errors.HR_ENROLLMENT_EMPLOYEE_INACTIVE,
  HR_ENROLLMENT_DUPLICATE: errors.HR_ENROLLMENT_DUPLICATE,
  HR_ENROLLMENT_INVALID_STATE: errors.HR_ENROLLMENT_INVALID_STATE,
  HR_TRAINING_SESSION_FULL: errors.HR_TRAINING_SESSION_FULL,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createTrainingEnrollmentRoute = ({ enrollments, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/training/enrollments",
    operationId: "createTrainingEnrollment",
    tags: ["training"],
    summary: "Enroll an employee in a training session",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateEnrollmentSchema } } },
    },
    responses: {
      201: jsonOk("Enrollment created", EnrollmentDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_TRAINING_MODULE_DISABLED,
        Code.HR_ENROLLMENT_FORBIDDEN,
      ]),
      404: jsonError("Not found", [
        Code.HR_ENROLLMENT_EMPLOYEE_NOT_FOUND,
        Code.HR_ENROLLMENT_SESSION_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_ENROLLMENT_EMPLOYEE_INACTIVE,
        Code.HR_ENROLLMENT_DUPLICATE,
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
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await enrollments.create(user.id, orgId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "training",
    })
  })

  return router
}

export default createTrainingEnrollmentRoute
