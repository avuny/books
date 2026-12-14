import { createRoute } from "@hono/zod-openapi"
import type { MiddlewareHandler } from "hono"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  BillOfMaterialsErrorCode as Code,
  BomAvailabilityQuerySchema,
  BomAvailabilityResponseSchema,
  BomDetailDtoSchema,
  BomDtoSchema,
  BomEstimateQuerySchema,
  BomEstimateResponseSchema,
  BomListQuerySchema,
  BomListResponseSchema,
  CreateBomSchema,
  ItemBomsResponseSchema,
  RoleErrorCode,
  UpdateBomSchema,
  type PermissionKey,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { requireAuth as defaultRequireAuth } from "../../auth/index.js"
import { billOfMaterialsErrorMap } from "../bill-of-materials.error-map.js"
import { billOfMaterialsService } from "../deps.js"
import type { BillOfMaterialsService } from "../bill-of-materials.service.js"

export interface RouteDeps {
  service: BillOfMaterialsService
  requireAuth: MiddlewareHandler
  requirePermission?: (permission: PermissionKey) => MiddlewareHandler
}

const errorMap = billOfMaterialsErrorMap as any

const NOT_FOUND: [string, ...string[]] = [Code.BOM_NOT_FOUND]
const CONFLICT: [string, ...string[]] = [Code.BOM_CODE_TAKEN, Code.BOM_IN_USE, Code.ITEM_HAS_ACTIVE_BOM]
const UNPROCESSABLE: [string, ...string[]] = [
  Code.BOM_OUTPUT_ITEM_INVALID,
  Code.BOM_COMPONENT_INVALID,
  Code.BOM_COMPONENT_DUPLICATE,
  Code.BOM_SELF_COMPONENT,
  Code.BOM_CYCLE,
  Code.BOM_TOO_MANY_LINES,
  Code.BOM_NO_LINES,
  Code.BOM_COST_TYPE_INVALID,
  Code.BOM_SCRAP_INVALID,
]

const orgParam = z.object({ orgId: z.string().uuid() })
const ids = z.object({ orgId: z.string().uuid(), id: z.string().uuid() })
const itemIds = z.object({ orgId: z.string().uuid(), itemId: z.string().uuid() })

export const createBillOfMaterialsRoutes = ({ service, requireAuth, requirePermission = defaultRequirePermission }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const base = (permission: PermissionKey, method: "get" | "post" | "patch" | "delete", path: string, operationId: string, summary: string) =>
    ({ method, path, operationId, tags: ["bill-of-materials"] as string[], summary, middleware: [requireAuth, requirePermission(permission)] as MiddlewareHandler[] })
  const common = {
    403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
    404: jsonError("Not found", NOT_FOUND),
    409: jsonError("Conflict", CONFLICT),
    422: jsonError("Unprocessable", UNPROCESSABLE),
    ...globalErrorResponses,
  }
  const run = async (c: any, status: 200 | 201, result: any): Promise<any> =>
    handleResult({ c, result, successStatus: status, errorMap, errorTrans: trans({ lang: getRequestLocale() }), moduleName: "bill-of-materials" })

  const list = createRoute({
    ...base("read:bill-of-materials", "get", "/organizations/{orgId}/boms", "listBoms", "List bills of materials"),
    request: { params: orgParam, query: BomListQuerySchema },
    responses: { 200: jsonOk("BOMs retrieved", BomListResponseSchema), ...common },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) => {
    const { orgId } = c.req.valid("param")
    return run(c, 200, await service.list(c.get("user").id, orgId, c.req.valid("query")))
  })

  const create = createRoute({
    ...base("create:bill-of-materials", "post", "/organizations/{orgId}/boms", "createBom", "Create a bill of materials"),
    request: { params: orgParam, body: { content: { "application/json": { schema: CreateBomSchema } } } },
    responses: { 201: jsonOk("BOM created", BomDetailDtoSchema), ...common },
  })
  router.use(honoPath(create.path), requireAuth)
  router.openapi(create, async (c) => {
    const { orgId } = c.req.valid("param")
    return run(c, 201, await service.create(c.get("user").id, orgId, c.req.valid("json")))
  })

  const get = createRoute({
    ...base("read:bill-of-materials", "get", "/organizations/{orgId}/boms/{id}", "getBom", "Get a bill of materials with lines"),
    request: { params: ids },
    responses: { 200: jsonOk("BOM retrieved", BomDetailDtoSchema), ...common },
  })
  router.use(honoPath(get.path), requireAuth)
  router.openapi(get, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.get(c.get("user").id, orgId, id))
  })

  const update = createRoute({
    ...base("update:bill-of-materials", "patch", "/organizations/{orgId}/boms/{id}", "updateBom", "Update a bill of materials (lines replace as a set)"),
    request: { params: ids, body: { content: { "application/json": { schema: UpdateBomSchema } } } },
    responses: { 200: jsonOk("BOM updated", BomDetailDtoSchema), ...common },
  })
  router.use(honoPath(update.path), requireAuth)
  router.openapi(update, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.update(c.get("user").id, orgId, id, c.req.valid("json")))
  })

  const del = createRoute({
    ...base("delete:bill-of-materials", "delete", "/organizations/{orgId}/boms/{id}", "deleteBom", "Delete a bill of materials (blocked once an assembly order references it)"),
    request: { params: ids },
    responses: { 200: jsonOk("BOM deleted", z.object({ id: z.string().uuid() })), ...common },
  })
  router.use(honoPath(del.path), requireAuth)
  router.openapi(del, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.delete(c.get("user").id, orgId, id))
  })

  const activate = createRoute({
    ...base("update:bill-of-materials", "post", "/organizations/{orgId}/boms/{id}/activate", "activateBom", "Activate a bill of materials (cycle check runs)"),
    request: { params: ids },
    responses: { 200: jsonOk("BOM activated", BomDtoSchema), ...common },
  })
  router.use(honoPath(activate.path), requireAuth)
  router.openapi(activate, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.activate(c.get("user").id, orgId, id))
  })

  const deactivate = createRoute({
    ...base("update:bill-of-materials", "post", "/organizations/{orgId}/boms/{id}/deactivate", "deactivateBom", "Deactivate a bill of materials (clears the default flag)"),
    request: { params: ids },
    responses: { 200: jsonOk("BOM deactivated", BomDtoSchema), ...common },
  })
  router.use(honoPath(deactivate.path), requireAuth)
  router.openapi(deactivate, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.deactivate(c.get("user").id, orgId, id))
  })

  const setDefault = createRoute({
    ...base("update:bill-of-materials", "post", "/organizations/{orgId}/boms/{id}/set-default", "setBomDefault", "Make this the default BOM of its output item"),
    request: { params: ids },
    responses: { 200: jsonOk("Default set", BomDtoSchema), ...common },
  })
  router.use(honoPath(setDefault.path), requireAuth)
  router.openapi(setDefault, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.setDefault(c.get("user").id, orgId, id))
  })

  const estimate = createRoute({
    ...base("read:bill-of-materials", "get", "/organizations/{orgId}/boms/{id}/estimate", "estimateBom", "Estimated cost scaled to a quantity (labeled estimate, never the posted cost)"),
    request: { params: ids, query: BomEstimateQuerySchema },
    responses: { 200: jsonOk("Estimate computed", BomEstimateResponseSchema), ...common },
  })
  router.use(honoPath(estimate.path), requireAuth)
  router.openapi(estimate, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.estimate(c.get("user").id, orgId, id, c.req.valid("query")))
  })

  const availability = createRoute({
    ...base("read:bill-of-materials", "get", "/organizations/{orgId}/boms/{id}/availability", "bomAvailability", "Max buildable output units from stock available now in a warehouse"),
    request: { params: ids, query: BomAvailabilityQuerySchema },
    responses: { 200: jsonOk("Availability computed", BomAvailabilityResponseSchema), ...common },
  })
  router.use(honoPath(availability.path), requireAuth)
  router.openapi(availability, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.availability(c.get("user").id, orgId, id, c.req.valid("query")))
  })

  const itemBoms = createRoute({
    ...base("read:bill-of-materials", "get", "/organizations/{orgId}/items/{itemId}/boms", "listItemBoms", "Bills of materials whose output is this item"),
    request: { params: itemIds },
    responses: { 200: jsonOk("BOMs retrieved", ItemBomsResponseSchema), ...common },
  })
  router.use(honoPath(itemBoms.path), requireAuth)
  router.openapi(itemBoms, async (c) => {
    const { orgId, itemId } = c.req.valid("param")
    return run(c, 200, await service.listForItem(c.get("user").id, orgId, itemId))
  })

  const itemUsedIn = createRoute({
    ...base("read:bill-of-materials", "get", "/organizations/{orgId}/items/{itemId}/used-in", "listItemUsedIn", "Bills of materials that use this item as a component"),
    request: { params: itemIds },
    responses: { 200: jsonOk("BOMs retrieved", ItemBomsResponseSchema), ...common },
  })
  router.use(honoPath(itemUsedIn.path), requireAuth)
  router.openapi(itemUsedIn, async (c) => {
    const { orgId, itemId } = c.req.valid("param")
    return run(c, 200, await service.listUsedIn(c.get("user").id, orgId, itemId))
  })

  return router
}

export const billOfMaterialsRoutes = createBillOfMaterialsRoutes({ service: billOfMaterialsService, requireAuth: defaultRequireAuth })
export default billOfMaterialsRoutes
