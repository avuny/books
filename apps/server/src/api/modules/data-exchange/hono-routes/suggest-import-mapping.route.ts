import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DataExchangeErrorCode as Code,
  SuggestImportMappingBodySchema,
  SuggestImportMappingResponseSchema,
  DataExchangeJobIdParamSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  DATA_EXCHANGE_FORBIDDEN: errors.DATA_EXCHANGE_FORBIDDEN,
  DATA_EXCHANGE_JOB_NOT_FOUND: errors.DATA_EXCHANGE_JOB_NOT_FOUND,
  IMPORT_INVALID_STATE: errors.IMPORT_INVALID_STATE,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const suggestImportMappingRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/data-exchange/imports/{jobId}/mapping/suggest",
    operationId: "suggestImportMapping",
    tags: ["data-exchange"],
    summary: "Suggest a field mapping",
    middleware: [requireAuth] as const,
    request: {
      params: DataExchangeJobIdParamSchema,
      body: { content: { "application/json": { schema: SuggestImportMappingBodySchema } } },
    },
    responses: {
      200: jsonOk("Suggested mapping", SuggestImportMappingResponseSchema),
      403: jsonError("Forbidden", [Code.DATA_EXCHANGE_FORBIDDEN]),
      404: jsonError("Not found", [Code.DATA_EXCHANGE_JOB_NOT_FOUND]),
      409: jsonError("Invalid state", [Code.IMPORT_INVALID_STATE]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, jobId } = c.req.valid("param")
    c.req.valid("json")
    const result = await service.suggestMapping(user.id, orgId, jobId)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
