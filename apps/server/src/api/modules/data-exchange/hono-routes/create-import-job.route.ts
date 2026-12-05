import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DataExchangeErrorCode as Code,
  CreateImportJobBodySchema,
  CreateImportJobHeadersSchema,
  ImportJobDtoSchema,
  DataExchangeOrgParamSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors, moduleNotEnabledHttp } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  DATA_EXCHANGE_FORBIDDEN: errors.DATA_EXCHANGE_FORBIDDEN,
  ...moduleNotEnabledHttp,
  IMPORT_ENTITY_UNSUPPORTED: errors.IMPORT_ENTITY_UNSUPPORTED,
  IMPORT_TOO_MANY_OPEN_JOBS: errors.IMPORT_TOO_MANY_OPEN_JOBS,
} as const

const errorMap = rawErrorMap as Record<Code | "MODULE_NOT_ENABLED", (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const createImportJobRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/data-exchange/imports",
    operationId: "createImportJob",
    tags: ["data-exchange"],
    summary: "Create an import job",
    middleware: [requireAuth] as const,
    request: {
      params: DataExchangeOrgParamSchema,
      headers: CreateImportJobHeadersSchema,
      body: { content: { "application/json": { schema: CreateImportJobBodySchema } } },
    },
    responses: {
      201: jsonOk("Import job created", ImportJobDtoSchema),
      400: jsonError("Unsupported entity", [Code.IMPORT_ENTITY_UNSUPPORTED]),
      403: jsonError("Forbidden", [Code.DATA_EXCHANGE_FORBIDDEN, "MODULE_NOT_ENABLED"]),
      409: jsonError("Too many open jobs", [Code.IMPORT_TOO_MANY_OPEN_JOBS]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const { "idempotency-key": key } = c.req.valid("header")
    const result = await service.createJob(user.id, orgId, body, key)
    return handleResult({ c, result, successStatus: 201, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
