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
  DecideLeaveRequestResponseSchema,
  DecideLeaveRequestSchema,
} from "@avuny/contracts/leave"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_LEAVE_REQUEST_MODULE_DISABLED: errors.HR_LEAVE_REQUEST_MODULE_DISABLED,
  HR_LEAVE_REQUEST_SELF_APPROVAL: errors.HR_LEAVE_REQUEST_SELF_APPROVAL,
  HR_LEAVE_REQUEST_FORBIDDEN: errors.HR_LEAVE_REQUEST_FORBIDDEN,
  HR_LEAVE_REQUEST_NOT_FOUND: errors.HR_LEAVE_REQUEST_NOT_FOUND,
  HR_LEAVE_REQUEST_ALREADY_DECIDED: errors.HR_LEAVE_REQUEST_ALREADY_DECIDED,
  HR_LEAVE_REQUEST_OVERLAP: errors.HR_LEAVE_REQUEST_OVERLAP,
  HR_LEAVE_REQUEST_INVALID_STATE: errors.HR_LEAVE_REQUEST_INVALID_STATE,
  HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE: errors.HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const decideLeaveRequestRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/leave-requests/{requestId}/decide",
    operationId: "decideLeaveRequest",
    tags: ["leave"],
    summary: "Approve or reject a leave request (manager chain — R4)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), requestId: z.string().uuid() }),
      body: { content: { "application/json": { schema: DecideLeaveRequestSchema } } },
    },
    responses: {
      200: jsonOk("Leave request decided", DecideLeaveRequestResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_LEAVE_REQUEST_MODULE_DISABLED,
        Code.HR_LEAVE_REQUEST_SELF_APPROVAL,
        Code.HR_LEAVE_REQUEST_FORBIDDEN,
      ]),
      404: jsonError("Not found", [
        Code.HR_LEAVE_REQUEST_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_LEAVE_REQUEST_ALREADY_DECIDED,
        Code.HR_LEAVE_REQUEST_INVALID_STATE,
        Code.HR_LEAVE_REQUEST_OVERLAP,
        Code.HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, requestId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.decideLeaveRequest(user.id, orgId, requestId, body)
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

export default decideLeaveRequestRoute
