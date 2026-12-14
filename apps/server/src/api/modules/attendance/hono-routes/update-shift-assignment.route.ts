import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { attendanceErrorsHttpMap as errors } from "../attendance.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  AttendanceErrorCode as Code,
  ShiftAssignmentDtoSchema,
  UpdateShiftAssignmentSchema,
} from "@avuny/contracts/attendance"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_SHIFT_MODULE_DISABLED: errors.HR_SHIFT_MODULE_DISABLED,
  HR_ATTENDANCE_FORBIDDEN: errors.HR_ATTENDANCE_FORBIDDEN,
  HR_SHIFT_ASSIGNMENT_NOT_FOUND: errors.HR_SHIFT_ASSIGNMENT_NOT_FOUND,
  HR_SHIFT_ASSIGNMENT_SHIFT_NOT_FOUND: errors.HR_SHIFT_ASSIGNMENT_SHIFT_NOT_FOUND,
  HR_SHIFT_ASSIGNMENT_OVERLAP: errors.HR_SHIFT_ASSIGNMENT_OVERLAP,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateShiftAssignmentRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/hr/shift-assignments/{assignmentId}",
    operationId: "updateShiftAssignment",
    tags: ["attendance"],
    summary: "Update a shift assignment",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), assignmentId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateShiftAssignmentSchema } } },
    },
    responses: {
      200: jsonOk("Shift assignment updated", ShiftAssignmentDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_SHIFT_MODULE_DISABLED,
        Code.HR_ATTENDANCE_FORBIDDEN,
      ]),
      404: jsonError("Not found", [
        Code.HR_SHIFT_ASSIGNMENT_NOT_FOUND,
        Code.HR_SHIFT_ASSIGNMENT_SHIFT_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_SHIFT_ASSIGNMENT_OVERLAP,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, assignmentId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.updateShiftAssignment(user.id, orgId, assignmentId, body)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "attendance",
    })
  })

  return router
}

export default updateShiftAssignmentRoute
