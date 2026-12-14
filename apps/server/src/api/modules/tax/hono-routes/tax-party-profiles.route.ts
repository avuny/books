import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  TaxErrorCode as Code,
  TaxPartyProfileDtoSchema,
  TaxPartyProfileListResponseSchema,
  RoleErrorCode,
  UpsertTaxPartyProfileSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { pickTaxErrors } from "../tax.error-map.js"
import { toTaxPartyProfileDto } from "../tax.mapper.js"
import { TAX_PERMISSIONS as P } from "../tax.permissions.js"
import type { RouteDeps } from "./module-routes.types.js"

const orgParam = z.object({ orgId: z.string().uuid() })
const idParam = z.object({ orgId: z.string().uuid(), profileId: z.string().uuid() })

export const taxPartyProfileRoutes = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const listRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/party-profiles",
    operationId: "listTaxPartyProfiles",
    tags: ["tax"],
    summary: "List party tax profiles",
    middleware: [requireAuth, requirePermission(P.PARTY_PROFILE_LIST)] as const,
    request: { params: orgParam },
    responses: {
      200: jsonOk("Party tax profiles retrieved", TaxPartyProfileListResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(listRoute.path), requireAuth)
  router.openapi(listRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const { orgId } = c.req.valid("param")
    const rows = await service.listPartyProfiles(orgId)
    return handleResult({
      c,
      result: { success: true, data: { items: rows.map(toTaxPartyProfileDto) } },
      successStatus: 200,
      errorMap: pickTaxErrors(),
      errorTrans,
      moduleName: "tax",
    })
  })

  const upsertRoute = createRoute({
    method: "put",
    path: "/organizations/{orgId}/tax/party-profiles",
    operationId: "upsertTaxPartyProfile",
    tags: ["tax"],
    summary: "Create or update the tax profile of one party",
    middleware: [requireAuth, requirePermission(P.PARTY_PROFILE_UPDATE)] as const,
    request: {
      params: orgParam,
      body: { content: { "application/json": { schema: UpsertTaxPartyProfileSchema } } },
    },
    responses: {
      200: jsonOk("Party tax profile saved", TaxPartyProfileDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CLASS_NOT_FOUND]),
      422: jsonError("Invalid class", [Code.TAX_RULE_INVALID]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(upsertRoute.path), requireAuth)
  router.openapi(upsertRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.upsertPartyProfile(user.id, orgId, body)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxPartyProfileDto(result.data) } : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_CLASS_NOT_FOUND", "TAX_RULE_INVALID"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const readRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/party-profiles/{profileId}",
    operationId: "getTaxPartyProfile",
    tags: ["tax"],
    summary: "Read one party tax profile",
    middleware: [requireAuth, requirePermission(P.PARTY_PROFILE_READ)] as const,
    request: { params: idParam },
    responses: {
      200: jsonOk("Party tax profile retrieved", TaxPartyProfileDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_PARTY_PROFILE_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(readRoute.path), requireAuth)
  router.openapi(readRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const { orgId, profileId } = c.req.valid("param")
    const row = await service.getPartyProfile(orgId, profileId)
    return handleResult({
      c,
      result: row
        ? { success: true, data: toTaxPartyProfileDto(row) }
        : { success: false, error: Code.TAX_PARTY_PROFILE_NOT_FOUND, msg: "Tax party profile not found" },
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_PARTY_PROFILE_NOT_FOUND"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const deleteRoute = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/tax/party-profiles/{profileId}",
    operationId: "deleteTaxPartyProfile",
    tags: ["tax"],
    summary: "Delete a party tax profile",
    middleware: [requireAuth, requirePermission(P.PARTY_PROFILE_DELETE)] as const,
    request: { params: idParam },
    responses: {
      200: jsonOk("Party tax profile deleted", z.object({ deleted: z.boolean() })),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_PARTY_PROFILE_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(deleteRoute.path), requireAuth)
  router.openapi(deleteRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, profileId } = c.req.valid("param")
    const result = await service.deletePartyProfile(user.id, orgId, profileId)
    return handleResult({
      c,
      result: result.success ? { success: true, data: { deleted: true } } : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_PARTY_PROFILE_NOT_FOUND"),
      errorTrans,
      moduleName: "tax",
    })
  })

  return router
}
