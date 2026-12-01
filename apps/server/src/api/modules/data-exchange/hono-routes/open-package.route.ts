import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { DataExchangeErrorCode as Code, DataExchangeOrgParamSchema, PackagePlanResponseSchema } from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { dataExchangeErrorsHttpMap as errors } from "../data-exchange.errors.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { ZIP_LIMITS } from "../zip-reader.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  DATA_EXCHANGE_FORBIDDEN: errors.DATA_EXCHANGE_FORBIDDEN,
  IMPORT_FILE_TOO_LARGE: errors.IMPORT_FILE_TOO_LARGE,
  IMPORT_FILE_EMPTY: errors.IMPORT_FILE_EMPTY,
  IMPORT_FILE_UNREADABLE: errors.IMPORT_FILE_UNREADABLE,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const openPackageRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/data-exchange/packages/open",
    operationId: "openMigrationPackage",
    tags: ["data-exchange"],
    summary: "Open a migration package ZIP and return its import plan (the raw ZIP is the request body)",
    middleware: [requireAuth] as const,
    request: { params: DataExchangeOrgParamSchema },
    responses: {
      200: jsonOk("Package plan", PackagePlanResponseSchema),
      403: jsonError("Forbidden", [Code.DATA_EXCHANGE_FORBIDDEN]),
      413: jsonError("File too large", [Code.IMPORT_FILE_TOO_LARGE]),
      422: jsonError("File unusable", [Code.IMPORT_FILE_EMPTY, Code.IMPORT_FILE_UNREADABLE]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    // Refuse oversize uploads before reading the body when the client declares a length.
    const declared = Number(c.req.header("content-length") ?? "0")
    const bytes = declared > ZIP_LIMITS.compressedBytes ? null : new Uint8Array(await c.req.arrayBuffer())
    const result = await service.openPackage(user.id, orgId, bytes)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "data-exchange" })
  })

  return router
}
