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
  AttendanceRecordDtoSchema,
  ClockOutSchema,
} from "@avuny/contracts/attendance"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_ATTENDANCE_MODULE_DISABLED: errors.HR_ATTENDANCE_MODULE_DISABLED,
  HR_ATTENDANCE_RECORD_NOT_FOUND: errors.HR_ATTENDANCE_RECORD_NOT_FOUND,
  HR_ATTENDANCE_RECORD_NOT_OPEN: errors.HR_ATTENDANCE_RECORD_NOT_OPEN,
  HR_ATTENDANCE_RECORD_CLOSED: errors.HR_ATTENDANCE_RECORD_CLOSED,
  HR_ATTENDANCE_CHECK_OUT_BEFORE_CHECK_IN: errors.HR_ATTENDANCE_CHECK_OUT_BEFORE_CHECK_IN,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const clockOutRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/attendance/{recordId}/clock-out",
    operationId: "clockOut",
    tags: ["attendance"],
    summary: "Clock out (stores the computed minutes at close — R2, R4)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), recordId: z.string().uuid() }),
      body: { content: { "application/json": { schema: ClockOutSchema } } },
    },
    responses: {
      200: jsonOk("Clocked out", AttendanceRecordDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_ATTENDANCE_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_ATTENDANCE_RECORD_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_ATTENDANCE_RECORD_CLOSED,
      ]),
      422: jsonError("Unprocessable entity", [
        Code.HR_ATTENDANCE_RECORD_NOT_OPEN,
        Code.HR_ATTENDANCE_CHECK_OUT_BEFORE_CHECK_IN,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, recordId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.clockOut(user.id, orgId, recordId, body)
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

export default clockOutRoute
