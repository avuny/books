import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { expensesErrorsHttpMap as errors } from "../expenses.errors.js"
import { expensesPostingErrorsHttpMap as postingErrors } from "../expenses.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ExpenseErrorCode as Code,
  RecoverExpenseAdvanceResponseSchema,
  RecoverExpenseAdvanceSchema,
} from "@avuny/contracts/expenses"
import { RoleErrorCode } from "@avuny/contracts"
import type { ExpenseServiceCode } from "../expenses.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_ADVANCE_MODULE_DISABLED: errors.HR_ADVANCE_MODULE_DISABLED,
  HR_ADVANCE_FORBIDDEN: errors.HR_ADVANCE_FORBIDDEN,
  JOURNAL_NOT_POSTED_MODULE_OFF: postingErrors.JOURNAL_NOT_POSTED_MODULE_OFF,
  HR_ADVANCE_NOT_FOUND: errors.HR_ADVANCE_NOT_FOUND,
  HR_ADVANCE_INVALID_STATE: errors.HR_ADVANCE_INVALID_STATE,
  HR_ACCOUNT_MAPPING_MISSING: errors.HR_ACCOUNT_MAPPING_MISSING,
  JOURNAL_ENTRY_PERIOD_CLOSED: postingErrors.JOURNAL_ENTRY_PERIOD_CLOSED,
} as const

const errorMap = rawErrorMap as Record<
  ExpenseServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const recoverExpenseAdvanceRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/advances/{expenseAdvanceId}/recover",
    operationId: "recoverExpenseAdvance",
    tags: ["expenses"],
    summary: "Recover the full remaining balance of a given advance (posts employee_advance_recovered)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), expenseAdvanceId: z.string().uuid() }),
      body: { content: { "application/json": { schema: RecoverExpenseAdvanceSchema } } },
    },
    responses: {
      200: jsonOk("Expense advance recovered", RecoverExpenseAdvanceResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_ADVANCE_MODULE_DISABLED,
        Code.HR_ADVANCE_FORBIDDEN,
        "JOURNAL_NOT_POSTED_MODULE_OFF",
      ]),
      404: jsonError("Not found", [
        Code.HR_ADVANCE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_ADVANCE_INVALID_STATE,
        Code.HR_ACCOUNT_MAPPING_MISSING,
        "JOURNAL_ENTRY_PERIOD_CLOSED",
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
    const result = await service.recoverExpenseAdvance(user.id, orgId, expenseAdvanceId, body)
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

export default recoverExpenseAdvanceRoute
