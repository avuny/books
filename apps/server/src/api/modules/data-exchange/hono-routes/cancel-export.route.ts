import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DataExchangeErrorCode as Code,
  DataExchangeJobIdParamSchema,
  ExportJobDtoSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  DATA_EXCHANGE_JOB_NOT_FOUND: errors.DATA_EXCHANGE_JOB_NOT_FOUND,
  EXPORT_INVALID_STATE: errors.EXPORT_INVALID_STATE,
  EXPORT_ENTITY_UNSUPPORTED: errors.EXPORT_ENTITY_UNSUPPORTED,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const cancelExportRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/data-exchange/exports/{jobId}/cancel",
    operationId: "cancelExport",
    tags: ["data-exchange"],
    summary: "Cancel an export job",
    middleware: [requireAuth] as const,
    request: {
      params: DataExchangeJobIdParamSchema,
    },
    responses: {
      400: jsonError("Unsupported", [Code.EXPORT_ENTITY_UNSUPPORTED]),
      200: jsonOk("Export job", ExportJobDtoSchema),
      404: jsonError("Not found", [Code.DATA_EXCHANGE_JOB_NOT_FOUND]),
      409: jsonError("Invalid state", [Code.EXPORT_INVALID_STATE]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, jobId } = c.req.valid("param")
    const result = await service.cancelExport(user.id, orgId, jobId)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
