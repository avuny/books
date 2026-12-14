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
  HolidayDtoSchema,
  UpdateHolidaySchema,
} from "@avuny/contracts/attendance"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_HOLIDAY_MODULE_DISABLED: errors.HR_HOLIDAY_MODULE_DISABLED,
  HR_HOLIDAY_NOT_FOUND: errors.HR_HOLIDAY_NOT_FOUND,
  HR_HOLIDAY_DATE_CONFLICT: errors.HR_HOLIDAY_DATE_CONFLICT,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateHolidayRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/hr/holidays/{holidayId}",
    operationId: "updateHoliday",
    tags: ["attendance"],
    summary: "Update a holiday",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), holidayId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateHolidaySchema } } },
    },
    responses: {
      200: jsonOk("Holiday updated", HolidayDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_HOLIDAY_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_HOLIDAY_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_HOLIDAY_DATE_CONFLICT,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, holidayId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.updateHoliday(user.id, orgId, holidayId, body)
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

export default updateHolidayRoute
