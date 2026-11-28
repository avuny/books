import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DataExchangeErrorCode as Code,
  ImportJobListResponseSchema,
  ListImportJobsQuerySchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  DATA_EXCHANGE_FORBIDDEN: errors.DATA_EXCHANGE_FORBIDDEN,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const listImportJobsRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/data-exchange/imports",
    operationId: "listImportJobs",
    tags: ["data-exchange"],
    summary: "List import jobs the caller may see",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: ListImportJobsQuerySchema,
    },
    responses: {
      200: jsonOk("List import jobs the caller may see", ImportJobListResponseSchema),
      403: jsonError("Forbidden", [Code.DATA_EXCHANGE_FORBIDDEN]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const query = c.req.valid("query")
    const result = await service.listJobs(user.id, orgId, query)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
