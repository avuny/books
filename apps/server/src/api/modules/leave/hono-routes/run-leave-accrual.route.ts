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
  RunLeaveAccrualResponseSchema,
  RunLeaveAccrualSchema,
} from "@avuny/contracts/leave"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_LEAVE_LEDGER_MODULE_DISABLED: errors.HR_LEAVE_LEDGER_MODULE_DISABLED,
  HR_LEAVE_ACCRUAL_INVALID_PERIOD: errors.HR_LEAVE_ACCRUAL_INVALID_PERIOD,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const runLeaveAccrualRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/leave-accrual/run",
    operationId: "runLeaveAccrual",
    tags: ["leave"],
    summary: "Run the idempotent leave accrual job for a period (R6)",
    // v1 creates no accrual rows (no monthly rate source exists), so the
    // response's `reasons` tally is the point of the call: it reports why
    // each employee produced no row instead of a bare skip count (#1571).
    description:
      "Validates the period, matches the in-force policies per employee and reports, per employee, why no accrual row was created. v1 creates no rows: no monthly accrual rate exists yet.",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: RunLeaveAccrualSchema } } },
    },
    responses: {
      200: jsonOk("Leave accrual run complete", RunLeaveAccrualResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_LEAVE_LEDGER_MODULE_DISABLED,
      ]),
      422: jsonError("Unprocessable entity", [
        Code.HR_LEAVE_ACCRUAL_INVALID_PERIOD,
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
    const result = await service.runLeaveAccrual(user.id, orgId, body)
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

export default runLeaveAccrualRoute
