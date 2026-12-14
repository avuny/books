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
} from "@avuny/contracts/attendance"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_HOLIDAY_NOT_FOUND: errors.HR_HOLIDAY_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getHolidayRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/holidays/{holidayId}",
    operationId: "getHoliday",
    tags: ["attendance"],
    summary: "Get one holiday",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), holidayId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Holiday retrieved", HolidayDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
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
    const result = await service.getHoliday(user.id, orgId, holidayId)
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

export default getHolidayRoute
