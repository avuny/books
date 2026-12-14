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
  DeleteShiftAssignmentResponseSchema,
} from "@avuny/contracts/attendance"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_SHIFT_MODULE_DISABLED: errors.HR_SHIFT_MODULE_DISABLED,
  HR_ATTENDANCE_FORBIDDEN: errors.HR_ATTENDANCE_FORBIDDEN,
  HR_SHIFT_ASSIGNMENT_NOT_FOUND: errors.HR_SHIFT_ASSIGNMENT_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteShiftAssignmentRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/shift-assignments/{assignmentId}",
    operationId: "deleteShiftAssignment",
    tags: ["attendance"],
    summary: "Delete a shift assignment",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), assignmentId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Shift assignment deleted", DeleteShiftAssignmentResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_SHIFT_MODULE_DISABLED,
        Code.HR_ATTENDANCE_FORBIDDEN,
      ]),
      404: jsonError("Not found", [
        Code.HR_SHIFT_ASSIGNMENT_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, assignmentId } = c.req.valid("param")
    const result = await service.deleteShiftAssignment(user.id, orgId, assignmentId)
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

export default deleteShiftAssignmentRoute
