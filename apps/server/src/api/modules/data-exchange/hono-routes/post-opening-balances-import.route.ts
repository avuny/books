import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DataExchangeErrorCode as Code,
  OpeningBalancesPostResponseSchema,
  DataExchangeJobIdParamSchema,
  PostOpeningBalancesImportBodySchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  DATA_EXCHANGE_FORBIDDEN: errors.DATA_EXCHANGE_FORBIDDEN,
  DATA_EXCHANGE_JOB_NOT_FOUND: errors.DATA_EXCHANGE_JOB_NOT_FOUND,
  IMPORT_INVALID_STATE: errors.IMPORT_INVALID_STATE,
  IMPORT_VALIDATION_STALE: errors.IMPORT_VALIDATION_STALE,
  IMPORT_LOCKED: errors.IMPORT_LOCKED,
  IMPORT_ENTITY_UNSUPPORTED: errors.IMPORT_ENTITY_UNSUPPORTED,
  IMPORT_CONFIRMATION_REQUIRED: errors.IMPORT_CONFIRMATION_REQUIRED,
  IMPORT_POST_REJECTED: errors.IMPORT_POST_REJECTED,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const postOpeningBalancesImportRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/data-exchange/imports/{jobId}/opening-balances/post",
    operationId: "postOpeningBalancesImport",
    tags: ["data-exchange"],
    summary: "Post the opening balances as one journal entry (typed confirmation required)",
    middleware: [requireAuth] as const,
    request: {
      params: DataExchangeJobIdParamSchema,
      body: { content: { "application/json": { schema: PostOpeningBalancesImportBodySchema } } },
    },
    responses: {
      200: jsonOk("Posted", OpeningBalancesPostResponseSchema),
      403: jsonError("Forbidden", [Code.DATA_EXCHANGE_FORBIDDEN]),
      404: jsonError("Not found", [Code.DATA_EXCHANGE_JOB_NOT_FOUND]),
      409: jsonError("Invalid state", [Code.IMPORT_INVALID_STATE, Code.IMPORT_VALIDATION_STALE, Code.IMPORT_LOCKED]),
      400: jsonError("Entity mismatch", [Code.IMPORT_ENTITY_UNSUPPORTED]),
      422: jsonError("Confirmation missing or rejected by the books", [Code.IMPORT_CONFIRMATION_REQUIRED, Code.IMPORT_POST_REJECTED]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, jobId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.postOpeningBalancesImport(user.id, orgId, jobId, body)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
