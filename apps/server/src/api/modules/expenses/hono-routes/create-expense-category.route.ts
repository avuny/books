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
  CreateExpenseCategorySchema,
  ExpenseCategoryDtoSchema,
} from "@avuny/contracts/expenses"
import { RoleErrorCode } from "@avuny/contracts"
import type { ExpenseServiceCode } from "../expenses.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_EXPENSE_CATEGORY_MODULE_DISABLED: errors.HR_EXPENSE_CATEGORY_MODULE_DISABLED,
  HR_EXPENSE_CATEGORY_CODE_CONFLICT: errors.HR_EXPENSE_CATEGORY_CODE_CONFLICT,
} as const

const errorMap = rawErrorMap as Record<
  ExpenseServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createExpenseCategoryRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/expense-categories",
    operationId: "createExpenseCategory",
    tags: ["expenses"],
    summary: "Create an expense category (draft) in the organization",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateExpenseCategorySchema } } },
    },
    responses: {
      201: jsonOk("Expense category created", ExpenseCategoryDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_EXPENSE_CATEGORY_MODULE_DISABLED,
      ]),
      409: jsonError("Conflict", [
        Code.HR_EXPENSE_CATEGORY_CODE_CONFLICT,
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
    const result = await service.createExpenseCategory(user.id, orgId, body)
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

export default createExpenseCategoryRoute
