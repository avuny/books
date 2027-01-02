import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  CreateTaxRateSchema,
  TaxErrorCode as Code,
  TaxRateDtoSchema,
  TaxRateListResponseSchema,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { pickTaxErrors } from "../tax.error-map.js"
import { toTaxRateDto } from "../tax.mapper.js"
import { TAX_PERMISSIONS as P } from "../tax.permissions.js"
import type { RouteDeps } from "./module-routes.types.js"

const orgParam = z.object({ orgId: z.string().uuid() })

export const taxRateRoutes = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const listRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/codes/{codeId}/rates",
    operationId: "listTaxRates",
    tags: ["tax"],
    summary: "List the rates of one tax code",
    middleware: [requireAuth, requirePermission(P.RATE_LIST)] as const,
    request: { params: z.object({ orgId: z.string().uuid(), codeId: z.string().uuid() }) },
    responses: {
      200: jsonOk("Tax rates retrieved", TaxRateListResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CODE_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(listRoute.path), requireAuth)
  router.openapi(listRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const { orgId, codeId } = c.req.valid("param")
    const code = await service.getCode(orgId, codeId)
    const rows = code ? await service.listRates(orgId, codeId) : null
    return handleResult({
      c,
      result: rows
        ? { success: true as const, data: { items: rows.map(toTaxRateDto) } }
        : { success: false as const, error: Code.TAX_CODE_NOT_FOUND, msg: "Tax code not found" },
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_CODE_NOT_FOUND"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const createRoute_ = createRoute({
    method: "post",
    path: "/organizations/{orgId}/tax/rates",
    operationId: "createTaxRate",
    tags: ["tax"],
    summary: "Add a rate row (a later open ended row closes the current one, T5)",
    middleware: [requireAuth, requirePermission(P.RATE_CREATE)] as const,
    request: {
      params: orgParam,
      body: { content: { "application/json": { schema: CreateTaxRateSchema } } },
    },
    responses: {
      201: jsonOk("Tax rate created", TaxRateDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CODE_NOT_FOUND]),
      409: jsonError("Conflict", [Code.TAX_RATE_OVERLAP]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(createRoute_.path), requireAuth)
  router.openapi(createRoute_, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.createRate(user.id, orgId, body)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxRateDto(result.data) } : result,
      successStatus: 201,
      errorMap: pickTaxErrors("TAX_CODE_NOT_FOUND", "TAX_RATE_OVERLAP"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const deleteRoute = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/tax/codes/{codeId}/rates/{rateId}",
    operationId: "deleteTaxRate",
    tags: ["tax"],
    summary: "Delete a rate row while its tax code is still a draft (same-day correction, #2254)",
    middleware: [requireAuth, requirePermission(P.RATE_DELETE)] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), codeId: z.string().uuid(), rateId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Tax rate deleted", z.object({ deleted: z.boolean() })),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CODE_NOT_FOUND, Code.TAX_RATE_NOT_FOUND]),
      422: jsonError("Not a draft", [Code.TAX_CODE_NOT_DRAFT]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(deleteRoute.path), requireAuth)
  router.openapi(deleteRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, codeId, rateId } = c.req.valid("param")
    const result = await service.deleteRate(user.id, orgId, codeId, rateId)
    return handleResult({
      c,
      result: result.success ? { success: true, data: { deleted: true } } : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_CODE_NOT_FOUND", "TAX_RATE_NOT_FOUND", "TAX_CODE_NOT_DRAFT"),
      errorTrans,
      moduleName: "tax",
    })
  })

  return router
}
