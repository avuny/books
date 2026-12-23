import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  CreateTaxGroupSchema,
  TaxErrorCode as Code,
  TaxGroupDtoSchema,
  TaxGroupListResponseSchema,
  RoleErrorCode,
  UpdateTaxGroupSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { pickTaxErrors, pickTaxWriteErrors } from "../tax.error-map.js"
import { TranslationErrorCode } from "@avuny/contracts/translations"
import { toTaxGroupDto } from "../tax.mapper.js"
import { TAX_PERMISSIONS as P } from "../tax.permissions.js"
import type { RouteDeps } from "./module-routes.types.js"

const orgParam = z.object({ orgId: z.string().uuid() })
const idParam = z.object({ orgId: z.string().uuid(), groupId: z.string().uuid() })

export const taxGroupRoutes = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const listRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/groups",
    operationId: "listTaxGroups",
    tags: ["tax"],
    summary: "List tax groups with their members",
    middleware: [requireAuth, requirePermission(P.GROUP_LIST)] as const,
    request: { params: orgParam },
    responses: {
      200: jsonOk("Tax groups retrieved", TaxGroupListResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(listRoute.path), requireAuth)
  router.openapi(listRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const { orgId } = c.req.valid("param")
    const groups = await service.listGroups(orgId)
    const items = []
    for (const group of groups) {
      const full = await service.getGroup(orgId, group.id)
      if (full) items.push(toTaxGroupDto(full.group, full.members))
    }
    return handleResult({
      c,
      result: { success: true, data: { items } },
      successStatus: 200,
      errorMap: pickTaxErrors(),
      errorTrans,
      moduleName: "tax",
    })
  })

  const createRoute_ = createRoute({
    method: "post",
    path: "/organizations/{orgId}/tax/groups",
    operationId: "createTaxGroup",
    tags: ["tax"],
    summary: "Create a tax group (starts DRAFT)",
    middleware: [requireAuth, requirePermission(P.GROUP_CREATE)] as const,
    request: {
      params: orgParam,
      body: { content: { "application/json": { schema: CreateTaxGroupSchema } } },
    },
    responses: {
      201: jsonOk("Tax group created", TaxGroupDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CODE_NOT_FOUND]),
      409: jsonError("Conflict", [Code.TAX_CODE_TAKEN]),
      422: jsonError("Invalid group", [
        Code.TAX_GROUP_INVALID,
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
    const result = await service.createGroup(user.id, orgId, body)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxGroupDto(result.data.group, result.data.members) } : result,
      successStatus: 201,
      errorMap: pickTaxWriteErrors("TAX_CODE_NOT_FOUND", "TAX_CODE_TAKEN", "TAX_GROUP_INVALID"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const readRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/groups/{groupId}",
    operationId: "getTaxGroup",
    tags: ["tax"],
    summary: "Read one tax group with its members",
    middleware: [requireAuth, requirePermission(P.GROUP_READ)] as const,
    request: { params: idParam },
    responses: {
      200: jsonOk("Tax group retrieved", TaxGroupDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_GROUP_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(readRoute.path), requireAuth)
  router.openapi(readRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const { orgId, groupId } = c.req.valid("param")
    const full = await service.getGroup(orgId, groupId)
    return handleResult({
      c,
      result: full
        ? { success: true, data: toTaxGroupDto(full.group, full.members) }
        : { success: false, error: Code.TAX_GROUP_NOT_FOUND, msg: "Tax group not found" },
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_GROUP_NOT_FOUND"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const updateRoute = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/tax/groups/{groupId}",
    operationId: "updateTaxGroup",
    tags: ["tax"],
    summary: "Update a tax group's names or members",
    middleware: [requireAuth, requirePermission(P.GROUP_UPDATE)] as const,
    request: {
      params: idParam,
      body: { content: { "application/json": { schema: UpdateTaxGroupSchema } } },
    },
    responses: {
      200: jsonOk("Tax group updated", TaxGroupDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_GROUP_NOT_FOUND, Code.TAX_CODE_NOT_FOUND]),
      422: jsonError("Invalid group", [
        Code.TAX_GROUP_INVALID,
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
    const { orgId, groupId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.updateGroup(user.id, orgId, groupId, body)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxGroupDto(result.data.group, result.data.members) } : result,
      successStatus: 200,
      errorMap: pickTaxWriteErrors("TAX_GROUP_NOT_FOUND", "TAX_CODE_NOT_FOUND", "TAX_GROUP_INVALID"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const activateRoute = createRoute({
    method: "post",
    path: "/organizations/{orgId}/tax/groups/{groupId}/activate",
    operationId: "activateTaxGroup",
    tags: ["tax"],
    summary: "Activate a tax group (every member code must be ACTIVE)",
    middleware: [requireAuth, requirePermission(P.GROUP_UPDATE)] as const,
    request: { params: idParam },
    responses: {
      200: jsonOk("Tax group activated", TaxGroupDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_GROUP_NOT_FOUND]),
      422: jsonError("Member code not active", [Code.TAX_CODE_INACTIVE]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(activateRoute.path), requireAuth)
  router.openapi(activateRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, groupId } = c.req.valid("param")
    const result = await service.activateGroup(user.id, orgId, groupId)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxGroupDto(result.data, (await service.getGroup(orgId, groupId))?.members ?? []) } : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_GROUP_NOT_FOUND", "TAX_CODE_INACTIVE"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const deactivateRoute = createRoute({
    method: "post",
    path: "/organizations/{orgId}/tax/groups/{groupId}/deactivate",
    operationId: "deactivateTaxGroup",
    tags: ["tax"],
    summary: "Deactivate a tax group",
    middleware: [requireAuth, requirePermission(P.GROUP_UPDATE)] as const,
    request: { params: idParam },
    responses: {
      200: jsonOk("Tax group deactivated", TaxGroupDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_GROUP_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(deactivateRoute.path), requireAuth)
  router.openapi(deactivateRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, groupId } = c.req.valid("param")
    const result = await service.deactivateGroup(user.id, orgId, groupId)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxGroupDto(result.data, (await service.getGroup(orgId, groupId))?.members ?? []) } : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_GROUP_NOT_FOUND"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const deleteRoute = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/tax/groups/{groupId}",
    operationId: "deleteTaxGroup",
    tags: ["tax"],
    summary: "Delete a draft tax group",
    middleware: [requireAuth, requirePermission(P.GROUP_DELETE)] as const,
    request: { params: idParam },
    responses: {
      200: jsonOk("Tax group deleted", z.object({ deleted: z.boolean() })),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_GROUP_NOT_FOUND]),
      422: jsonError("Not a draft", [Code.TAX_GROUP_NOT_DRAFT]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(deleteRoute.path), requireAuth)
  router.openapi(deleteRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, groupId } = c.req.valid("param")
    const result = await service.deleteGroup(user.id, orgId, groupId)
    return handleResult({
      c,
      result: result.success ? { success: true, data: { deleted: true } } : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_GROUP_NOT_FOUND", "TAX_GROUP_NOT_DRAFT"),
      errorTrans,
      moduleName: "tax",
    })
  })

  return router
}
