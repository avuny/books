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
  DecideExpenseLoanResponseSchema,
  DecideExpenseLoanSchema,
} from "@avuny/contracts/expenses"
import { RoleErrorCode } from "@avuny/contracts"
import type { ExpenseServiceCode } from "../expenses.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_LOAN_MODULE_DISABLED: errors.HR_LOAN_MODULE_DISABLED,
  HR_LOAN_FORBIDDEN: errors.HR_LOAN_FORBIDDEN,
  HR_LOAN_SELF_APPROVAL: errors.HR_LOAN_SELF_APPROVAL,
  HR_LOAN_NOT_FOUND: errors.HR_LOAN_NOT_FOUND,
  HR_LOAN_INVALID_STATE: errors.HR_LOAN_INVALID_STATE,
  HR_LOAN_ALREADY_DECIDED: errors.HR_LOAN_ALREADY_DECIDED,
  HR_LOAN_INVALID_INSTALLMENTS: errors.HR_LOAN_INVALID_INSTALLMENTS,
} as const

const errorMap = rawErrorMap as Record<
  ExpenseServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const decideExpenseLoanRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/loans/{expenseLoanId}/decide",
    operationId: "decideExpenseLoan",
    tags: ["expenses"],
    summary: "Approve or reject a submitted employee loan (approval creates the installments)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), expenseLoanId: z.string().uuid() }),
      body: { content: { "application/json": { schema: DecideExpenseLoanSchema } } },
    },
    responses: {
      200: jsonOk("Expense loan decided", DecideExpenseLoanResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_LOAN_MODULE_DISABLED,
        Code.HR_LOAN_FORBIDDEN,
        Code.HR_LOAN_SELF_APPROVAL,
      ]),
      404: jsonError("Not found", [
        Code.HR_LOAN_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_LOAN_INVALID_STATE,
        Code.HR_LOAN_ALREADY_DECIDED,
      ]),
      422: jsonError("Unprocessable entity", [
        Code.HR_LOAN_INVALID_INSTALLMENTS,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, expenseLoanId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.decideExpenseLoan(user.id, orgId, expenseLoanId, body)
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

export default decideExpenseLoanRoute
