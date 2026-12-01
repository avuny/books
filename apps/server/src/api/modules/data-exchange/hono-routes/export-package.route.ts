import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { DataExchangeErrorCode as Code, DataExchangeOrgParamSchema, ExportPackageBodySchema, ExportPackageResponseSchema } from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  DATA_EXCHANGE_FORBIDDEN: errors.DATA_EXCHANGE_FORBIDDEN,
  EXPORT_ENTITY_UNSUPPORTED: errors.EXPORT_ENTITY_UNSUPPORTED,
  EXPORT_FIELD_FORBIDDEN: errors.EXPORT_FIELD_FORBIDDEN,
  EXPORT_TOO_LARGE: errors.EXPORT_TOO_LARGE,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const exportPackageRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/data-exchange/packages/export",
    operationId: "exportMigrationPackage",
    tags: ["data-exchange"],
    summary: "Build a migration package ZIP of the caller's own data (up to 2,000 rows per entity)",
    middleware: [requireAuth] as const,
    request: {
      params: DataExchangeOrgParamSchema,
      body: { content: { "application/json": { schema: ExportPackageBodySchema } } },
    },
    responses: {
      200: jsonOk("The package", ExportPackageResponseSchema),
      400: jsonError("Unsupported", [Code.EXPORT_ENTITY_UNSUPPORTED]),
      403: jsonError("Forbidden", [Code.DATA_EXCHANGE_FORBIDDEN, Code.EXPORT_FIELD_FORBIDDEN]),
      413: jsonError("Too large", [Code.EXPORT_TOO_LARGE]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.exportPackage(user.id, orgId, body)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
