import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DataExchangeErrorCode as Code,
  SaveImportMappingBodySchema,
  SaveImportMappingResponseSchema,
  DataExchangeJobIdParamSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  DATA_EXCHANGE_FORBIDDEN: errors.DATA_EXCHANGE_FORBIDDEN,
  DATA_EXCHANGE_JOB_NOT_FOUND: errors.DATA_EXCHANGE_JOB_NOT_FOUND,
  IMPORT_MAPPING_INVALID: errors.IMPORT_MAPPING_INVALID,
  IMPORT_INVALID_STATE: errors.IMPORT_INVALID_STATE,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const saveImportMappingRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "put",
    path: "/organizations/{orgId}/data-exchange/imports/{jobId}/mapping",
    operationId: "saveImportMapping",
    tags: ["data-exchange"],
    summary: "Save the field mapping",
    middleware: [requireAuth] as const,
    request: {
      params: DataExchangeJobIdParamSchema,
      body: { content: { "application/json": { schema: SaveImportMappingBodySchema } } },
    },
    responses: {
      200: jsonOk("Mapping saved or issues found", SaveImportMappingResponseSchema),
      403: jsonError("Forbidden", [Code.DATA_EXCHANGE_FORBIDDEN]),
      404: jsonError("Not found", [Code.DATA_EXCHANGE_JOB_NOT_FOUND]),
      409: jsonError("Invalid state", [Code.IMPORT_INVALID_STATE]),
      422: jsonError("Mapping not valid", [Code.IMPORT_MAPPING_INVALID]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, jobId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.saveMapping(user.id, orgId, jobId, body)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
