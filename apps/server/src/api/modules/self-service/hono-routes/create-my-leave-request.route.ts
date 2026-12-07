import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { selfServiceErrorsHttpMap as errors } from "../self-service.errors.js"
import { leaveErrorsHttpMap as leaveErrors } from "../../leave/leave.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  LeaveErrorCode as LeaveCode,
  LeaveRequestDtoSchema,
} from "@avuny/contracts/leave"
import { MeCreateLeaveRequestSchema } from "@avuny/contracts/self-service"
import { SelfServiceErrorCode as Code } from "@avuny/contracts/self-service"
import { RoleErrorCode } from "@avuny/contracts"
import type { SelfServiceCode } from "../self-service.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_SELF_MODULE_DISABLED: errors.HR_SELF_MODULE_DISABLED,
  HR_SELF_EMPLOYEE_NOT_LINKED: errors.HR_SELF_EMPLOYEE_NOT_LINKED,
  HR_LEAVE_REQUEST_MODULE_DISABLED:
    leaveErrors.HR_LEAVE_REQUEST_MODULE_DISABLED,
  HR_LEAVE_REQUEST_FORBIDDEN: leaveErrors.HR_LEAVE_REQUEST_FORBIDDEN,
  HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND:
    leaveErrors.HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND,
  HR_LEAVE_TYPE_NOT_FOUND: leaveErrors.HR_LEAVE_TYPE_NOT_FOUND,
  HR_LEAVE_REQUEST_OVERLAP: leaveErrors.HR_LEAVE_REQUEST_OVERLAP,
  HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE:
    leaveErrors.HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE,
  HR_LEAVE_REQUEST_INVALID_DATE_RANGE:
    leaveErrors.HR_LEAVE_REQUEST_INVALID_DATE_RANGE,
  HR_LEAVE_REQUEST_INVALID_HALF_DAY:
    leaveErrors.HR_LEAVE_REQUEST_INVALID_HALF_DAY,
} as const

const errorMap = rawErrorMap as Record<
  SelfServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createMyLeaveRequestRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/me/leave/requests",
    operationId: "createMyLeaveRequest",
    tags: ["self-service"],
    summary: "Create a leave request for the linked employee",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: {
        content: {
          "application/json": {
            schema: MeCreateLeaveRequestSchema,
          },
        },
      },
    },
    responses: {
      201: jsonOk("Leave request created", LeaveRequestDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_SELF_MODULE_DISABLED,
        LeaveCode.HR_LEAVE_REQUEST_MODULE_DISABLED,
        LeaveCode.HR_LEAVE_REQUEST_FORBIDDEN,
      ]),
      404: jsonError("Not found", [
        Code.HR_SELF_EMPLOYEE_NOT_LINKED,
        LeaveCode.HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND,
        LeaveCode.HR_LEAVE_TYPE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        LeaveCode.HR_LEAVE_REQUEST_OVERLAP,
        LeaveCode.HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE,
      ]),
      422: jsonError("Unprocessable", [
        LeaveCode.HR_LEAVE_REQUEST_INVALID_DATE_RANGE,
        LeaveCode.HR_LEAVE_REQUEST_INVALID_HALF_DAY,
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
    const result = await service.createMyLeaveRequest(user.id, orgId, body)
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

export default createMyLeaveRequestRoute
