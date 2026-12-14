import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DataExchangeErrorCode as Code,
  MappingTemplateDtoSchema,
  MappingTemplateIdParamSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  TEMPLATE_NOT_FOUND: errors.TEMPLATE_NOT_FOUND,
  TEMPLATE_FORBIDDEN: errors.TEMPLATE_FORBIDDEN,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const archiveMappingTemplateRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/data-exchange/templates/{templateId}",
    operationId: "archiveMappingTemplate",
    tags: ["data-exchange"],
    summary: "Archive a mapping template",
    middleware: [requireAuth] as const,
    request: {
      params: MappingTemplateIdParamSchema,
    },
    responses: {
      200: jsonOk("Archived template", MappingTemplateDtoSchema),
      403: jsonError("Not the owner", [Code.TEMPLATE_FORBIDDEN]),
      404: jsonError("Not found", [Code.TEMPLATE_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, templateId } = c.req.valid("param")
    const result = await service.archiveTemplate(user.id, orgId, templateId)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
