import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { trainingErrorMap as errors } from "../training.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  UpdateCourseSchema,
  CourseDtoSchema,
  TrainingErrorCode as Code
} from "@avuny/contracts/training"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_TRAINING_MODULE_DISABLED: errors.HR_TRAINING_MODULE_DISABLED,
  HR_COURSE_NOT_FOUND: errors.HR_COURSE_NOT_FOUND,
  HR_COURSE_CODE_TAKEN: errors.HR_COURSE_CODE_TAKEN,
  HR_COURSE_INVALID_STATE: errors.HR_COURSE_INVALID_STATE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateTrainingCourseRoute = ({ courses, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/hr/training/courses/{courseId}",
    operationId: "updateTrainingCourse",
    tags: ["training"],
    summary: "Update a training course",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), courseId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateCourseSchema } } },
    },
    responses: {
      200: jsonOk("Course updated", CourseDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_TRAINING_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_COURSE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_COURSE_CODE_TAKEN,
        Code.HR_COURSE_INVALID_STATE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, courseId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await courses.update(user.id, orgId, courseId, body)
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

export default updateTrainingCourseRoute
