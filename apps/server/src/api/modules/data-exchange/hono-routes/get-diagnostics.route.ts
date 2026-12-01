import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { DataExchangeErrorCode as Code, DataExchangeDiagnosticsResponseSchema, DataExchangeOrgParamSchema } from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = { DATA_EXCHANGE_FORBIDDEN: errors.DATA_EXCHANGE_FORBIDDEN } as const
const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const getDiagnosticsRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/data-exchange/diagnostics",
    operationId: "getDataExchangeDiagnostics",
    tags: ["data-exchange"],
    summary: "Job counts per status, stalled imports and limits (counts only)",
    middleware: [requireAuth] as const,
    request: { params: DataExchangeOrgParamSchema },
    responses: {
      200: jsonOk("Diagnostics", DataExchangeDiagnosticsResponseSchema),
      403: jsonError("Forbidden", [Code.DATA_EXCHANGE_FORBIDDEN]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const result = await service.getDiagnostics(user.id, orgId)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
