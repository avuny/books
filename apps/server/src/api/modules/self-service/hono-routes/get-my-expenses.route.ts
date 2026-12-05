import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { expensesErrorsHttpMap as expensesErrors } from "../../expenses/expenses.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  MeExpensesSectionDtoSchema,
} from "@avuny/contracts/self-service"
import {
  ExpenseClaimOffsetListQuerySchema,
  ExpenseDateSchema,
  ExpenseErrorCode as ExpenseCode,
} from "@avuny/contracts/expenses"
import { RoleErrorCode } from "@avuny/contracts"
import type { SelfServiceCode } from "../self-service.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND:
    expensesErrors.HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND,
  HR_EXPENSE_CLAIM_NOT_FOUND: expensesErrors.HR_EXPENSE_CLAIM_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  SelfServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getMyExpensesRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/me/expenses",
    operationId: "listMyExpenses",
    tags: ["self-service"],
    summary: "List the linked employee's expense claims and balance",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: ExpenseClaimOffsetListQuerySchema.omit({ employeeId: true }).extend({
        asOfDate: ExpenseDateSchema.optional(),
      }),
    },
    responses: {
      200: jsonOk(
        "Expenses section retrieved",
        MeExpensesSectionDtoSchema
      ),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
      ]),
      404: jsonError("Not found", [
        ExpenseCode.HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND,
        ExpenseCode.HR_EXPENSE_CLAIM_NOT_FOUND,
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
    const result = await service.listMyExpenses(user.id, orgId, query)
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

export default getMyExpensesRoute
