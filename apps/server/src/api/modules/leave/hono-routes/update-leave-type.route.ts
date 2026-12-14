import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { leaveErrorsHttpMap as errors } from "../leave.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  LeaveErrorCode as Code,
  LeaveTypeDtoSchema,
  UpdateLeaveTypeSchema,
} from "@avuny/contracts/leave"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_LEAVE_TYPE_MODULE_DISABLED: errors.HR_LEAVE_TYPE_MODULE_DISABLED,
  HR_LEAVE_TYPE_NOT_FOUND: errors.HR_LEAVE_TYPE_NOT_FOUND,
  HR_LEAVE_TYPE_CODE_CONFLICT: errors.HR_LEAVE_TYPE_CODE_CONFLICT,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateLeaveTypeRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/hr/leave-types/{typeId}",
    operationId: "updateLeaveType",
    tags: ["leave"],
    summary: "Update a leave type",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), typeId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateLeaveTypeSchema } } },
    },
    responses: {
      200: jsonOk("Leave type updated", LeaveTypeDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_LEAVE_TYPE_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_LEAVE_TYPE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_LEAVE_TYPE_CODE_CONFLICT,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, typeId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.updateLeaveType(user.id, orgId, typeId, body)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "leave",
    })
  })

  return router
}

export default updateLeaveTypeRoute
