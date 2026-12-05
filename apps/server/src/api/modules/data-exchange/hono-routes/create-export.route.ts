import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DataExchangeErrorCode as Code,
  DataExchangeOrgParamSchema,
  ExportJobDtoSchema,
  ExportSyncBodySchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors, moduleNotEnabledHttp } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  DATA_EXCHANGE_FORBIDDEN: errors.DATA_EXCHANGE_FORBIDDEN,
  ...moduleNotEnabledHttp,
  EXPORT_ENTITY_UNSUPPORTED: errors.EXPORT_ENTITY_UNSUPPORTED,
  EXPORT_FIELD_FORBIDDEN: errors.EXPORT_FIELD_FORBIDDEN,
  EXPORT_TOO_LARGE: errors.EXPORT_TOO_LARGE,
  EXPORT_TOO_MANY_JOBS: errors.EXPORT_TOO_MANY_JOBS,
} as const

const errorMap = rawErrorMap as Record<Code | "MODULE_NOT_ENABLED", (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const createExportRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/data-exchange/exports",
    operationId: "createExport",
    tags: ["data-exchange"],
    summary: "Create an export job",
    middleware: [requireAuth] as const,
    request: {
      params: DataExchangeOrgParamSchema,
      body: { content: { "application/json": { schema: ExportSyncBodySchema } } },
    },
    responses: {
      201: jsonOk("Export job created", ExportJobDtoSchema),
      400: jsonError("Unsupported entity", [Code.EXPORT_ENTITY_UNSUPPORTED]),
      403: jsonError("Forbidden", [Code.DATA_EXCHANGE_FORBIDDEN, Code.EXPORT_FIELD_FORBIDDEN, "MODULE_NOT_ENABLED"]),
      413: jsonError("Too large", [Code.EXPORT_TOO_LARGE]),
      409: jsonError("Too many exports", [Code.EXPORT_TOO_MANY_JOBS]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.createExport(user.id, orgId, body)
    return handleResult({ c, result, successStatus: 201, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
