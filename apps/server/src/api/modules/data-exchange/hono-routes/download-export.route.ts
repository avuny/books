import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DataExchangeErrorCode as Code,
  DataExchangeJobIdParamSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  DATA_EXCHANGE_FORBIDDEN: errors.DATA_EXCHANGE_FORBIDDEN,
  DATA_EXCHANGE_JOB_NOT_FOUND: errors.DATA_EXCHANGE_JOB_NOT_FOUND,
  EXPORT_EXPIRED: errors.EXPORT_EXPIRED,
  EXPORT_NOT_READY: errors.EXPORT_NOT_READY,
  EXPORT_ENTITY_UNSUPPORTED: errors.EXPORT_ENTITY_UNSUPPORTED,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const downloadExportRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/data-exchange/exports/{jobId}/download",
    operationId: "downloadExport",
    tags: ["data-exchange"],
    summary: "Download the export file",
    middleware: [requireAuth] as const,
    request: {
      params: DataExchangeJobIdParamSchema,
    },
    responses: {
      400: jsonError("Unsupported", [Code.EXPORT_ENTITY_UNSUPPORTED]),
      200: { description: "The file", content: { "application/octet-stream": { schema: z.string() } } },
      403: jsonError("Forbidden", [Code.DATA_EXCHANGE_FORBIDDEN]),
      404: jsonError("Not found", [Code.DATA_EXCHANGE_JOB_NOT_FOUND]),
      409: jsonError("Not ready", [Code.EXPORT_NOT_READY]),
      410: jsonError("Expired", [Code.EXPORT_EXPIRED]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, jobId } = c.req.valid("param")
    const result = await service.prepareDownload(user.id, orgId, jobId)
    if (!result.success) {
      return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "data-exchange" })
    }
    const file = result.data
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        for (let n = 0; n < file.chunkCount; n++) {
          const chunk = await file.readChunk(n)
          if (chunk) controller.enqueue(new Uint8Array(chunk))
        }
        controller.close()
      },
    })
    // The name is built from [a-z0-9_-] and a short extension, so it needs no escaping.
    return c.body(stream, 200, {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${file.fileName}"`,
      "Content-Length": String(file.fileSize),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    }) as never
  })

  return router
}
