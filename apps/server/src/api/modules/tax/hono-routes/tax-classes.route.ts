import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  CreateTaxClassSchema,
  TaxClassDtoSchema,
  TaxClassListResponseSchema,
  TaxErrorCode as Code,
  RoleErrorCode,
  UpdateTaxClassSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { pickTaxErrors, pickTaxWriteErrors } from "../tax.error-map.js"
import { TranslationErrorCode } from "@avuny/contracts/translations"
import { toTaxClassDto } from "../tax.mapper.js"
import { TAX_PERMISSIONS as P } from "../tax.permissions.js"
import type { RouteDeps } from "./module-routes.types.js"

const orgParam = z.object({ orgId: z.string().uuid() })
const idParam = z.object({ orgId: z.string().uuid(), classId: z.string().uuid() })

export const taxClassRoutes = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const listRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/classes",
    operationId: "listTaxClasses",
    tags: ["tax"],
    summary: "List item and party tax classes",
    middleware: [requireAuth, requirePermission(P.CLASS_LIST)] as const,
    request: { params: orgParam },
    responses: {
      200: jsonOk("Tax classes retrieved", TaxClassListResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(listRoute.path), requireAuth)
  router.openapi(listRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const { orgId } = c.req.valid("param")
    const rows = await service.listClasses(orgId)
    return handleResult({
      c,
      result: { success: true, data: { items: rows.map(toTaxClassDto) } },
      successStatus: 200,
      errorMap: pickTaxErrors(),
      errorTrans,
      moduleName: "tax",
    })
  })

  const createRoute_ = createRoute({
    method: "post",
    path: "/organizations/{orgId}/tax/classes",
    operationId: "createTaxClass",
    tags: ["tax"],
    summary: "Create a tax class",
    middleware: [requireAuth, requirePermission(P.CLASS_CREATE)] as const,
    request: {
      params: orgParam,
      body: { content: { "application/json": { schema: CreateTaxClassSchema } } },
    },
    responses: {
      201: jsonOk("Tax class created", TaxClassDtoSchema),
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
  router.use(honoPath(createRoute_.path), requireAuth)
  router.openapi(createRoute_, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.createClass(user.id, orgId, body)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxClassDto(result.data) } : result,
      successStatus: 201,
      errorMap: pickTaxWriteErrors("TAX_CODE_TAKEN"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const updateRoute = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/tax/classes/{classId}",
    operationId: "updateTaxClass",
    tags: ["tax"],
    summary: "Update a tax class's names or active flag",
    middleware: [requireAuth, requirePermission(P.CLASS_UPDATE)] as const,
    request: {
      params: idParam,
      body: { content: { "application/json": { schema: UpdateTaxClassSchema } } },
    },
    responses: {
      200: jsonOk("Tax class updated", TaxClassDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CLASS_NOT_FOUND]),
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
    const { orgId, classId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.updateClass(user.id, orgId, classId, body)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxClassDto(result.data) } : result,
      successStatus: 200,
      errorMap: pickTaxWriteErrors("TAX_CLASS_NOT_FOUND"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const deleteRoute = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/tax/classes/{classId}",
    operationId: "deleteTaxClass",
    tags: ["tax"],
    summary: "Delete a tax class that nothing references",
    middleware: [requireAuth, requirePermission(P.CLASS_DELETE)] as const,
    request: { params: idParam },
    responses: {
      200: jsonOk("Tax class deleted", z.object({ deleted: z.boolean() })),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CLASS_NOT_FOUND]),
      422: jsonError("Class in use", [Code.TAX_CLASS_IN_USE]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(deleteRoute.path), requireAuth)
  router.openapi(deleteRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, classId } = c.req.valid("param")
    const result = await service.deleteClass(user.id, orgId, classId)
    return handleResult({
      c,
      result: result.success ? { success: true, data: { deleted: true } } : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_CLASS_NOT_FOUND", "TAX_CLASS_IN_USE"),
      errorTrans,
      moduleName: "tax",
    })
  })

  return router
}
