import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  MeLeaveSectionDtoSchema,
} from "@avuny/contracts/self-service"
import { LeaveRequestOffsetListQuerySchema } from "@avuny/contracts/leave"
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

export const getMyLeaveRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/me/leave",
    operationId: "listMyLeave",
    tags: ["self-service"],
    summary: "List the linked employee's leave requests and balances",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: LeaveRequestOffsetListQuerySchema.omit({ employeeId: true }),
    },
    responses: {
      200: jsonOk("Leave section retrieved", MeLeaveSectionDtoSchema),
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
    const result = await service.listMyLeave(user.id, orgId, query)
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

export default getMyLeaveRoute
