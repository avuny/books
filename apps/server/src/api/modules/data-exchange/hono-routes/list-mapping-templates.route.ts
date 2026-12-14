import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DataExchangeErrorCode as Code,
  ListMappingTemplatesQuerySchema,
  MappingTemplateListResponseSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  DATA_EXCHANGE_FORBIDDEN: errors.DATA_EXCHANGE_FORBIDDEN,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const listMappingTemplatesRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/data-exchange/templates",
    operationId: "listMappingTemplates",
    tags: ["data-exchange"],
    summary: "List mapping templates the caller may use",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: ListMappingTemplatesQuerySchema,
    },
    responses: {
      200: jsonOk("Templates", MappingTemplateListResponseSchema),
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
    const result = await service.listTemplates(user.id, orgId, query)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
