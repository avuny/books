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
  DeleteHolidayResponseSchema,
} from "@avuny/contracts/attendance"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_HOLIDAY_MODULE_DISABLED: errors.HR_HOLIDAY_MODULE_DISABLED,
  HR_HOLIDAY_NOT_FOUND: errors.HR_HOLIDAY_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteHolidayRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/holidays/{holidayId}",
    operationId: "deleteHoliday",
    tags: ["attendance"],
    summary: "Delete a holiday",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), holidayId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Holiday deleted", DeleteHolidayResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_HOLIDAY_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_HOLIDAY_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, holidayId } = c.req.valid("param")
    const result = await service.deleteHoliday(user.id, orgId, holidayId)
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

export default deleteHolidayRoute
