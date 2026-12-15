import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DataExchangeErrorCode as Code,
  RoleErrorCode,
  TrialBalanceQuerySchema,
  TrialBalanceResponseSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/index.js"
import { dataExchangeErrorsHttpMap as errors } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  DATA_EXCHANGE_FORBIDDEN: errors.DATA_EXCHANGE_FORBIDDEN,
  IMPORT_ENTITY_UNSUPPORTED: errors.IMPORT_ENTITY_UNSUPPORTED,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const getTrialBalanceReportRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/data-exchange/reports/trial-balance",
    operationId: "getDataExchangeTrialBalance",
    tags: ["data-exchange"],
    summary: "Trial balance from posted journal entries (migration package reconciliation, read only)",
    // The same money figures as the accounting `/reports/trial-balance` read, so the same gate, in the
    // same order (#1216, following #1182/#1211).
    middleware: [requireAuth, requirePermission("read:accounting"), requirePermission("read_financial:accounting")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: TrialBalanceQuerySchema,
    },
    responses: {
      200: jsonOk("Trial balance report", TrialBalanceResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED, Code.DATA_EXCHANGE_FORBIDDEN]),
      400: jsonError("Not available", [Code.IMPORT_ENTITY_UNSUPPORTED]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const query = c.req.valid("query")
    const result = await service.getTrialBalanceReport(user.id, orgId, query)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
