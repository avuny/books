import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  CreateTaxCodeSchema,
  TaxCodeDtoSchema,
  TaxCodeListResponseSchema,
  TaxErrorCode as Code,
  RoleErrorCode,
  UpdateTaxCodeSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { pickTaxErrors, pickTaxWriteErrors } from "../tax.error-map.js"
import { TranslationErrorCode } from "@avuny/contracts/translations"
import { toTaxCodeDto } from "../tax.mapper.js"
import { TAX_PERMISSIONS as P } from "../tax.permissions.js"
import type { RouteDeps } from "./module-routes.types.js"

const orgParam = z.object({ orgId: z.string().uuid() })
const idParam = z.object({ orgId: z.string().uuid(), codeId: z.string().uuid() })

export const taxCodeRoutes = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const listRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/codes",
    operationId: "listTaxCodes",
    tags: ["tax"],
    summary: "List tax codes",
    middleware: [requireAuth, requirePermission(P.CODE_LIST)] as const,
    request: { params: orgParam },
    responses: {
      200: jsonOk("Tax codes retrieved", TaxCodeListResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(listRoute.path), requireAuth)
  router.openapi(listRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const { orgId } = c.req.valid("param")
    const rows = await service.listCodes(orgId)
    return handleResult({
      c,
      result: { success: true, data: { items: rows.map(toTaxCodeDto) } },
      successStatus: 200,
      errorMap: pickTaxErrors(),
      errorTrans,
      moduleName: "tax",
    })
  })

  const createCodeRoute = createRoute({
    method: "post",
    path: "/organizations/{orgId}/tax/codes",
    operationId: "createTaxCode",
    tags: ["tax"],
    summary: "Create a tax code (starts DRAFT)",
    middleware: [requireAuth, requirePermission(P.CODE_CREATE)] as const,
    request: {
      params: orgParam,
      body: { content: { "application/json": { schema: CreateTaxCodeSchema } } },
    },
    responses: {
      201: jsonOk("Tax code created", TaxCodeDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      409: jsonError("Conflict", [Code.TAX_CODE_TAKEN]),
      422: jsonError("Unprocessable entity", [
        TranslationErrorCode.TRANSLATION_MAP_INVALID,
        TranslationErrorCode.TRANSLATION_LOCALE_UNSUPPORTED,
        TranslationErrorCode.TRANSLATION_VALUE_INVALID,
        TranslationErrorCode.TRANSLATION_BASE_LOCALE_INVALID,
      ]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(createCodeRoute.path), requireAuth)
  router.openapi(createCodeRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.createCode(user.id, orgId, body)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxCodeDto(result.data) } : result,
      successStatus: 201,
      errorMap: pickTaxWriteErrors("TAX_CODE_TAKEN"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const readRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/codes/{codeId}",
    operationId: "getTaxCode",
    tags: ["tax"],
    summary: "Read one tax code",
    middleware: [requireAuth, requirePermission(P.CODE_READ)] as const,
    request: { params: idParam },
    responses: {
      200: jsonOk("Tax code retrieved", TaxCodeDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CODE_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(readRoute.path), requireAuth)
  router.openapi(readRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const { orgId, codeId } = c.req.valid("param")
    const row = await service.getCode(orgId, codeId)
    return handleResult({
      c,
      result: row
        ? { success: true, data: toTaxCodeDto(row) }
        : { success: false, error: Code.TAX_CODE_NOT_FOUND, msg: "Tax code not found" },
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_CODE_NOT_FOUND"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const updateRoute = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/tax/codes/{codeId}",
    operationId: "updateTaxCode",
    tags: ["tax"],
    summary: "Update a tax code's names, recoverable flag and source reference",
    middleware: [requireAuth, requirePermission(P.CODE_UPDATE)] as const,
    request: {
      params: idParam,
      body: { content: { "application/json": { schema: UpdateTaxCodeSchema } } },
    },
    responses: {
      200: jsonOk("Tax code updated", TaxCodeDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CODE_NOT_FOUND]),
      422: jsonError("Unprocessable entity", [
        TranslationErrorCode.TRANSLATION_MAP_INVALID,
        TranslationErrorCode.TRANSLATION_LOCALE_UNSUPPORTED,
        TranslationErrorCode.TRANSLATION_VALUE_INVALID,
        TranslationErrorCode.TRANSLATION_BASE_LOCALE_INVALID,
      ]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(updateRoute.path), requireAuth)
  router.openapi(updateRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, codeId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.updateCode(user.id, orgId, codeId, body)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxCodeDto(result.data) } : result,
      successStatus: 200,
      errorMap: pickTaxWriteErrors("TAX_CODE_NOT_FOUND"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const deleteRoute = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/tax/codes/{codeId}",
    operationId: "deleteTaxCode",
    tags: ["tax"],
    summary: "Delete a draft tax code that has no rates",
    middleware: [requireAuth, requirePermission(P.CODE_DELETE)] as const,
    request: { params: idParam },
    responses: {
      200: jsonOk("Tax code deleted", z.object({ deleted: z.boolean() })),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CODE_NOT_FOUND]),
      422: jsonError("Not a draft", [Code.TAX_CODE_NOT_DRAFT]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(deleteRoute.path), requireAuth)
  router.openapi(deleteRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, codeId } = c.req.valid("param")
    const result = await service.deleteCode(user.id, orgId, codeId)
    return handleResult({
      c,
      result: result.success ? { success: true, data: { deleted: true } } : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_CODE_NOT_FOUND", "TAX_CODE_NOT_DRAFT"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const signoffRoute = createRoute({
    method: "post",
    path: "/organizations/{orgId}/tax/codes/{codeId}/signoff",
    operationId: "signOffTaxCode",
    tags: ["tax"],
    summary: "Record the statutory sign-off (separate permission, D-TAX-3)",
    middleware: [requireAuth, requirePermission(P.CODE_SIGNOFF)] as const,
    request: { params: idParam },
    responses: {
      200: jsonOk("Tax code signed off", TaxCodeDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CODE_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(signoffRoute.path), requireAuth)
  router.openapi(signoffRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, codeId } = c.req.valid("param")
    const result = await service.signOffCode(user.id, orgId, codeId)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxCodeDto(result.data) } : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_CODE_NOT_FOUND"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const activateRoute = createRoute({
    method: "post",
    path: "/organizations/{orgId}/tax/codes/{codeId}/activate",
    operationId: "activateTaxCode",
    tags: ["tax"],
    summary: "Activate a tax code (statutory kinds need the sign-off first)",
    middleware: [requireAuth, requirePermission(P.CODE_UPDATE)] as const,
    request: { params: idParam },
    responses: {
      200: jsonOk("Tax code activated", TaxCodeDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CODE_NOT_FOUND]),
      422: jsonError("Sign-off required", [Code.TAX_SIGNOFF_REQUIRED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(activateRoute.path), requireAuth)
  router.openapi(activateRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, codeId } = c.req.valid("param")
    const result = await service.activateCode(user.id, orgId, codeId)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxCodeDto(result.data) } : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_CODE_NOT_FOUND", "TAX_SIGNOFF_REQUIRED"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const deactivateRoute = createRoute({
    method: "post",
    path: "/organizations/{orgId}/tax/codes/{codeId}/deactivate",
    operationId: "deactivateTaxCode",
    tags: ["tax"],
    summary: "Deactivate a tax code (existing documents keep it, T15)",
    middleware: [requireAuth, requirePermission(P.CODE_UPDATE)] as const,
    request: { params: idParam },
    responses: {
      200: jsonOk("Tax code deactivated", TaxCodeDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CODE_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(deactivateRoute.path), requireAuth)
  router.openapi(deactivateRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, codeId } = c.req.valid("param")
    const result = await service.deactivateCode(user.id, orgId, codeId)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxCodeDto(result.data) } : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_CODE_NOT_FOUND"),
      errorTrans,
      moduleName: "tax",
    })
  })

  return router
}
