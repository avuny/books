import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import { AttendanceRecordOffsetListQuerySchema } from "@avuny/contracts/attendance"
import { MeAttendanceSectionDtoSchema } from "@avuny/contracts/self-service"
import { RoleErrorCode } from "@avuny/contracts"
import type { SelfServiceCode } from "../self-service.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

const errorMap = rawErrorMap as Record<
  SelfServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getMyAttendanceRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/me/attendance",
    operationId: "listMyAttendance",
    tags: ["self-service"],
    summary: "List the linked employee's attendance records",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: AttendanceRecordOffsetListQuerySchema.omit({ employeeId: true }),
    },
    responses: {
      200: jsonOk(
        "Attendance records retrieved",
        MeAttendanceSectionDtoSchema
      ),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const query = c.req.valid("query")
    const result = await service.listMyAttendance(user.id, orgId, query)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "self-service",
    })
  })

  return router
}

export default getMyAttendanceRoute
