import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { expensesErrorsHttpMap as errors } from "../expenses.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ExpenseErrorCode as Code,
  DecideExpenseAdvanceResponseSchema,
  DecideExpenseAdvanceSchema,
} from "@avuny/contracts/expenses"
import { RoleErrorCode } from "@avuny/contracts"
import type { ExpenseServiceCode } from "../expenses.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_ADVANCE_MODULE_DISABLED: errors.HR_ADVANCE_MODULE_DISABLED,
  HR_ADVANCE_FORBIDDEN: errors.HR_ADVANCE_FORBIDDEN,
  HR_ADVANCE_SELF_APPROVAL: errors.HR_ADVANCE_SELF_APPROVAL,
  HR_ADVANCE_NOT_FOUND: errors.HR_ADVANCE_NOT_FOUND,
  HR_ADVANCE_INVALID_STATE: errors.HR_ADVANCE_INVALID_STATE,
  HR_ADVANCE_ALREADY_DECIDED: errors.HR_ADVANCE_ALREADY_DECIDED,
} as const

const errorMap = rawErrorMap as Record<
  ExpenseServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const decideExpenseAdvanceRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/advances/{expenseAdvanceId}/decide",
    operationId: "decideExpenseAdvance",
    tags: ["expenses"],
    summary: "Approve or reject a submitted employee advance",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), expenseAdvanceId: z.string().uuid() }),
      body: { content: { "application/json": { schema: DecideExpenseAdvanceSchema } } },
    },
    responses: {
      200: jsonOk("Expense advance decided", DecideExpenseAdvanceResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_ADVANCE_MODULE_DISABLED,
        Code.HR_ADVANCE_FORBIDDEN,
        Code.HR_ADVANCE_SELF_APPROVAL,
      ]),
      404: jsonError("Not found", [
        Code.HR_ADVANCE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_ADVANCE_INVALID_STATE,
        Code.HR_ADVANCE_ALREADY_DECIDED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, expenseAdvanceId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.decideExpenseAdvance(user.id, orgId, expenseAdvanceId, body)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "expenses",
    })
  })

  return router
}

export default decideExpenseAdvanceRoute
