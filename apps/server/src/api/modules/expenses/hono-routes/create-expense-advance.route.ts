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
  CreateExpenseAdvanceSchema,
  ExpenseAdvanceDtoSchema,
} from "@avuny/contracts/expenses"
import { RoleErrorCode } from "@avuny/contracts"
import type { ExpenseServiceCode } from "../expenses.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_ADVANCE_MODULE_DISABLED: errors.HR_ADVANCE_MODULE_DISABLED,
  HR_ADVANCE_FORBIDDEN: errors.HR_ADVANCE_FORBIDDEN,
  HR_ADVANCE_EMPLOYEE_NOT_FOUND: errors.HR_ADVANCE_EMPLOYEE_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  ExpenseServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createExpenseAdvanceRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/advances",
    operationId: "createExpenseAdvance",
    tags: ["expenses"],
    summary: "Create an employee advance (draft) in the organization",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateExpenseAdvanceSchema } } },
    },
    responses: {
      201: jsonOk("Expense advance created", ExpenseAdvanceDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_ADVANCE_MODULE_DISABLED,
        Code.HR_ADVANCE_FORBIDDEN,
      ]),
      404: jsonError("Not found", [
        Code.HR_ADVANCE_EMPLOYEE_NOT_FOUND,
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
    const result = await service.createExpenseAdvance(user.id, orgId, body)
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

export default createExpenseAdvanceRoute
