import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DataExchangeErrorCode as Code,
  MappingTemplateDtoSchema,
  MappingTemplateIdParamSchema,
  UpdateMappingTemplateBodySchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  TEMPLATE_NOT_FOUND: errors.TEMPLATE_NOT_FOUND,
  TEMPLATE_FORBIDDEN: errors.TEMPLATE_FORBIDDEN,
  TEMPLATE_NAME_TAKEN: errors.TEMPLATE_NAME_TAKEN,
  TEMPLATE_INVALID: errors.TEMPLATE_INVALID,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const updateMappingTemplateRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/data-exchange/templates/{templateId}",
    operationId: "updateMappingTemplate",
    tags: ["data-exchange"],
    summary: "Change a mapping template (a new definition adds a version)",
    middleware: [requireAuth] as const,
    request: {
      params: MappingTemplateIdParamSchema,
      body: { content: { "application/json": { schema: UpdateMappingTemplateBodySchema } } },
    },
    responses: {
      200: jsonOk("Template", MappingTemplateDtoSchema),
      403: jsonError("Not the owner", [Code.TEMPLATE_FORBIDDEN]),
      404: jsonError("Not found", [Code.TEMPLATE_NOT_FOUND]),
      409: jsonError("Name taken", [Code.TEMPLATE_NAME_TAKEN]),
      422: jsonError("Invalid", [Code.TEMPLATE_INVALID]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, templateId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.updateTemplate(user.id, orgId, templateId, body)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
