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
  ClockInSchema,
} from "@avuny/contracts/attendance"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_ATTENDANCE_MODULE_DISABLED: errors.HR_ATTENDANCE_MODULE_DISABLED,
  HR_ATTENDANCE_FORBIDDEN: errors.HR_ATTENDANCE_FORBIDDEN,
  HR_SHIFT_ASSIGNMENT_EMPLOYEE_NOT_FOUND: errors.HR_SHIFT_ASSIGNMENT_EMPLOYEE_NOT_FOUND,
  HR_ATTENDANCE_ALREADY_CHECKED_IN: errors.HR_ATTENDANCE_ALREADY_CHECKED_IN,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const clockInRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/attendance/clock-in",
    operationId: "clockIn",
    tags: ["attendance"],
    summary: "Clock in (work date is derived from the organization time zone — R1)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: ClockInSchema } } },
    },
    responses: {
      201: jsonOk("Clocked in", AttendanceRecordDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_ATTENDANCE_MODULE_DISABLED,
        Code.HR_ATTENDANCE_FORBIDDEN,
      ]),
      404: jsonError("Not found", [
        Code.HR_SHIFT_ASSIGNMENT_EMPLOYEE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_ATTENDANCE_ALREADY_CHECKED_IN,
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
    const result = await service.clockIn(user.id, orgId, body)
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

export default clockInRoute
