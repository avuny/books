import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { attendanceErrorsHttpMap as errors } from "../attendance.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  AttendanceCorrectionDtoSchema,
  AttendanceErrorCode as Code,
  CreateAttendanceCorrectionSchema,
} from "@avuny/contracts/attendance"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_ATTENDANCE_MODULE_DISABLED: errors.HR_ATTENDANCE_MODULE_DISABLED,
  HR_ATTENDANCE_RECORD_NOT_FOUND: errors.HR_ATTENDANCE_RECORD_NOT_FOUND,
  HR_ATTENDANCE_CORRECTION_RECORD_NOT_CLOSED: errors.HR_ATTENDANCE_CORRECTION_RECORD_NOT_CLOSED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createAttendanceCorrectionRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/attendance/corrections",
    operationId: "createAttendanceCorrection",
    tags: ["attendance"],
    summary: "Request a correction for a closed attendance record (R3)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateAttendanceCorrectionSchema } } },
    },
    responses: {
      201: jsonOk("Correction requested", AttendanceCorrectionDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_ATTENDANCE_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_ATTENDANCE_RECORD_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_ATTENDANCE_CORRECTION_RECORD_NOT_CLOSED,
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
    const result = await service.createCorrection(user.id, orgId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "attendance",
    })
  })

  return router
}

export default createAttendanceCorrectionRoute
