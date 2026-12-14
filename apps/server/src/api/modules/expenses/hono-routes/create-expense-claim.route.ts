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
  CreateExpenseClaimSchema,
  ExpenseClaimDtoSchema,
} from "@avuny/contracts/expenses"
import { RoleErrorCode } from "@avuny/contracts"
import type { ExpenseServiceCode } from "../expenses.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_EXPENSE_CLAIM_MODULE_DISABLED: errors.HR_EXPENSE_CLAIM_MODULE_DISABLED,
  HR_EXPENSE_CLAIM_FORBIDDEN: errors.HR_EXPENSE_CLAIM_FORBIDDEN,
  HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND: errors.HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND,
  HR_EXPENSE_CLAIM_CATEGORY_NOT_FOUND: errors.HR_EXPENSE_CLAIM_CATEGORY_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  ExpenseServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createExpenseClaimRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/expenses",
    operationId: "createExpenseClaim",
    tags: ["expenses"],
    summary: "Create an expense claim (draft) in the organization",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateExpenseClaimSchema } } },
    },
    responses: {
      201: jsonOk("Expense claim created", ExpenseClaimDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_EXPENSE_CLAIM_MODULE_DISABLED,
        Code.HR_EXPENSE_CLAIM_FORBIDDEN,
      ]),
      404: jsonError("Not found", [
        Code.HR_EXPENSE_CLAIM_EMPLOYEE_NOT_FOUND,
        Code.HR_EXPENSE_CLAIM_CATEGORY_NOT_FOUND,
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
    const result = await service.createExpenseClaim(user.id, orgId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "expenses",
    })
  })

  return router
}

export default createExpenseClaimRoute
