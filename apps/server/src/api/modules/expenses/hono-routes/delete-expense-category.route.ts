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
  DeleteExpenseCategoryResponseSchema,
} from "@avuny/contracts/expenses"
import { RoleErrorCode } from "@avuny/contracts"
import type { ExpenseServiceCode } from "../expenses.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_EXPENSE_CATEGORY_MODULE_DISABLED: errors.HR_EXPENSE_CATEGORY_MODULE_DISABLED,
  HR_EXPENSE_CATEGORY_NOT_FOUND: errors.HR_EXPENSE_CATEGORY_NOT_FOUND,
  HR_EXPENSE_CATEGORY_REFERENCED: errors.HR_EXPENSE_CATEGORY_REFERENCED,
} as const

const errorMap = rawErrorMap as Record<
  ExpenseServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteExpenseCategoryRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/expense-categories/{expenseCategoryId}",
    operationId: "deleteExpenseCategory",
    tags: ["expenses"],
    summary: "Soft-delete an expense category (refused while claim lines reference it)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), expenseCategoryId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Expense category deleted", DeleteExpenseCategoryResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_EXPENSE_CATEGORY_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_EXPENSE_CATEGORY_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_EXPENSE_CATEGORY_REFERENCED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, expenseCategoryId } = c.req.valid("param")
    const result = await service.deleteExpenseCategory(user.id, orgId, expenseCategoryId)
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

export default deleteExpenseCategoryRoute
