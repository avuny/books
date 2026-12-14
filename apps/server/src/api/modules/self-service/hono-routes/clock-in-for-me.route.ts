import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { selfServiceErrorsHttpMap as errors } from "../self-service.errors.js"
import { attendanceErrorsHttpMap as attendanceErrors } from "../../attendance/attendance.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  AttendanceErrorCode as AttendanceCode,
  AttendanceRecordDtoSchema,
} from "@avuny/contracts/attendance"
import { MeClockInSchema } from "@avuny/contracts/self-service"
import { SelfServiceErrorCode as Code } from "@avuny/contracts/self-service"
import { RoleErrorCode } from "@avuny/contracts"
import type { SelfServiceCode } from "../self-service.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_SELF_MODULE_DISABLED: errors.HR_SELF_MODULE_DISABLED,
  HR_SELF_EMPLOYEE_NOT_LINKED: errors.HR_SELF_EMPLOYEE_NOT_LINKED,
  HR_ATTENDANCE_MODULE_DISABLED:
    attendanceErrors.HR_ATTENDANCE_MODULE_DISABLED,
  HR_ATTENDANCE_FORBIDDEN: attendanceErrors.HR_ATTENDANCE_FORBIDDEN,
  HR_SHIFT_ASSIGNMENT_EMPLOYEE_NOT_FOUND:
    attendanceErrors.HR_SHIFT_ASSIGNMENT_EMPLOYEE_NOT_FOUND,
  HR_ATTENDANCE_ALREADY_CHECKED_IN:
    attendanceErrors.HR_ATTENDANCE_ALREADY_CHECKED_IN,
} as const

const errorMap = rawErrorMap as Record<
  SelfServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const clockInForMeRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/me/attendance/clock-in",
    operationId: "clockInForMe",
    tags: ["self-service"],
    summary: "Clock in the linked employee",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: {
        content: {
          "application/json": {
            schema: MeClockInSchema,
          },
        },
      },
    },
    responses: {
      201: jsonOk("Clocked in", AttendanceRecordDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_SELF_MODULE_DISABLED,
        AttendanceCode.HR_ATTENDANCE_MODULE_DISABLED,
        AttendanceCode.HR_ATTENDANCE_FORBIDDEN,
      ]),
      404: jsonError("Not found", [
        Code.HR_SELF_EMPLOYEE_NOT_LINKED,
        AttendanceCode.HR_SHIFT_ASSIGNMENT_EMPLOYEE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        AttendanceCode.HR_ATTENDANCE_ALREADY_CHECKED_IN,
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
    const result = await service.clockInForMe(user.id, orgId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "self-service",
    })
  })

  return router
}

export default clockInForMeRoute
