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
  CreateLeaveRequestSchema,
  LeaveRequestDtoSchema,
} from "@avuny/contracts/leave"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_LEAVE_REQUEST_MODULE_DISABLED: errors.HR_LEAVE_REQUEST_MODULE_DISABLED,
  HR_LEAVE_REQUEST_FORBIDDEN: errors.HR_LEAVE_REQUEST_FORBIDDEN,
  HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND: errors.HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND,
  HR_LEAVE_TYPE_NOT_FOUND: errors.HR_LEAVE_TYPE_NOT_FOUND,
  HR_LEAVE_REQUEST_INVALID_DATE_RANGE: errors.HR_LEAVE_REQUEST_INVALID_DATE_RANGE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createLeaveRequestRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/leave-requests",
    operationId: "createLeaveRequest",
    tags: ["leave"],
    summary: "Create a leave request (draft) in the organization",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateLeaveRequestSchema } } },
    },
    responses: {
      201: jsonOk("Leave request created", LeaveRequestDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_LEAVE_REQUEST_MODULE_DISABLED,
        Code.HR_LEAVE_REQUEST_FORBIDDEN,
      ]),
      404: jsonError("Not found", [
        Code.HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND,
        Code.HR_LEAVE_TYPE_NOT_FOUND,
      ]),
      422: jsonError("Unprocessable entity", [
        Code.HR_LEAVE_REQUEST_INVALID_DATE_RANGE,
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
    const result = await service.createLeaveRequest(user.id, orgId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "leave",
    })
  })

  return router
}

export default createLeaveRequestRoute
