import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  ReverseSalesReturnSchema,
  SalesReturnDtoSchema,
  SalesReturnErrorCode as Code,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { salesReturnErrorsHttpMap as errors } from "../sales-return.errors.js"
import type { RouteDeps } from "./module-routes.types.js"

// Keys here must match the codes declared in `responses` below; the cast only widens the key type.
const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  SALES_RETURN_NOT_FOUND: errors.SALES_RETURN_NOT_FOUND,
  SALES_RETURN_NOT_POSTED: errors.SALES_RETURN_NOT_POSTED,
  SALES_RETURN_HAS_CREDIT_NOTES: errors.SALES_RETURN_HAS_CREDIT_NOTES,
  SALES_RETURN_REVERSE_BLOCKED_STOCK_USED: errors.SALES_RETURN_REVERSE_BLOCKED_STOCK_USED,
  SALES_RETURN_POSTING_FAILED: errors.SALES_RETURN_POSTING_FAILED,
} as const

const errorMap = rawErrorMap as unknown as Record<Code | RoleErrorCode, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const reverseSalesReturnRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/sales-returns/{id}/reverse",
    operationId: "reverseSalesReturn",
    tags: ["sales-return"],
    summary: "Reverse a posted return: the goods go back out, its cost layers and entries are reversed",
    middleware: [requireAuth, requirePermission("reverse:sales-return")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), id: z.string().uuid() }),
      body: { content: { "application/json": { schema: ReverseSalesReturnSchema } } },
    },
    responses: {
      200: jsonOk("Sales return reversed", SalesReturnDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.SALES_RETURN_NOT_FOUND]),
      409: jsonError("Conflict", [
        Code.SALES_RETURN_NOT_POSTED,
        Code.SALES_RETURN_HAS_CREDIT_NOTES,
        Code.SALES_RETURN_REVERSE_BLOCKED_STOCK_USED,
        Code.SALES_RETURN_POSTING_FAILED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, id } = c.req.valid("param")
    const body = c.req.valid("json")

    const result = await service.reverse(user.id, orgId, id, body)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "sales-return" })
  })

  return router
}
