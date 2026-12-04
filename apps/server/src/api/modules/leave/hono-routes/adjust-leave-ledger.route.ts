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
  AdjustLeaveLedgerResponseSchema,
  AdjustLeaveLedgerSchema,
} from "@avuny/contracts/leave"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_LEAVE_LEDGER_MODULE_DISABLED: errors.HR_LEAVE_LEDGER_MODULE_DISABLED,
  HR_LEAVE_REQUEST_FORBIDDEN: errors.HR_LEAVE_REQUEST_FORBIDDEN,
  HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND: errors.HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND,
  HR_LEAVE_TYPE_NOT_FOUND: errors.HR_LEAVE_TYPE_NOT_FOUND,
  HR_LEAVE_LEDGER_INVALID_ADJUSTMENT: errors.HR_LEAVE_LEDGER_INVALID_ADJUSTMENT,
  HR_LEAVE_LEDGER_ACCRUAL_DUPLICATE: errors.HR_LEAVE_LEDGER_ACCRUAL_DUPLICATE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const adjustLeaveLedgerRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/leave-ledger/adjust",
    operationId: "adjustLeaveLedger",
    tags: ["leave"],
    summary: "Adjust a leave balance with a ledger row (R1)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: AdjustLeaveLedgerSchema } } },
    },
    responses: {
      201: jsonOk("Leave ledger adjusted", AdjustLeaveLedgerResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_LEAVE_LEDGER_MODULE_DISABLED,
        Code.HR_LEAVE_REQUEST_FORBIDDEN,
      ]),
      404: jsonError("Not found", [
        Code.HR_LEAVE_REQUEST_EMPLOYEE_NOT_FOUND,
        Code.HR_LEAVE_TYPE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_LEAVE_LEDGER_ACCRUAL_DUPLICATE,
      ]),
      422: jsonError("Unprocessable entity", [
        Code.HR_LEAVE_LEDGER_INVALID_ADJUSTMENT,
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
    const result = await service.adjustLeaveLedger(user.id, orgId, body)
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

export default adjustLeaveLedgerRoute
