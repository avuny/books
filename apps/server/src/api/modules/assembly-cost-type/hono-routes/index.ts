import { createRoute } from "@hono/zod-openapi"
import type { MiddlewareHandler } from "hono"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  AssemblyCostTypeDtoSchema,
  AssemblyCostTypeErrorCode as Code,
  AssemblyCostTypeListQuerySchema,
  AssemblyCostTypeListResponseSchema,
  CreateAssemblyCostTypeSchema,
  RoleErrorCode,
  UpdateAssemblyCostTypeSchema,
  type PermissionKey,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { requireAuth as defaultRequireAuth } from "../../auth/index.js"
import { assemblyCostTypeErrorMap } from "../assembly-cost-type.error-map.js"
import { assemblyCostTypeService } from "../deps.js"
import type { AssemblyCostTypeService } from "../assembly-cost-type.service.js"

export interface RouteDeps {
  service: AssemblyCostTypeService
  requireAuth: MiddlewareHandler
  requirePermission?: (permission: PermissionKey) => MiddlewareHandler
}

const errorMap = assemblyCostTypeErrorMap as any

const NOT_FOUND: [string, ...string[]] = [Code.ASSEMBLY_COST_TYPE_NOT_FOUND]
const UNPROCESSABLE: [string, ...string[]] = [Code.ASSEMBLY_COST_TYPE_EXPENSE_ACCOUNT_INVALID]
const CONFLICT: [string, ...string[]] = [
  Code.ASSEMBLY_COST_TYPE_NAME_TAKEN,
  Code.ASSEMBLY_COST_TYPE_IN_USE,
  Code.ASSEMBLY_COST_TYPE_DEFAULT_PROTECTED,
]

const orgParam = z.object({ orgId: z.string().uuid() })
const ids = z.object({ orgId: z.string().uuid(), id: z.string().uuid() })

export const createAssemblyCostTypeRoutes = ({ service, requireAuth, requirePermission = defaultRequirePermission }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const base = (permission: PermissionKey, method: "get" | "post" | "patch" | "delete", path: string, operationId: string, summary: string) =>
    ({ method, path, operationId, tags: ["assembly-cost-type"] as string[], summary, middleware: [requireAuth, requirePermission(permission)] as MiddlewareHandler[] })
  const common = {
    403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
    404: jsonError("Not found", NOT_FOUND),
    409: jsonError("Conflict", CONFLICT),
    422: jsonError("Unprocessable", UNPROCESSABLE),
    ...globalErrorResponses,
  }
  const run = async (c: any, status: 200 | 201, result: any): Promise<any> =>
    handleResult({ c, result, successStatus: status, errorMap, errorTrans: trans({ lang: getRequestLocale() }), moduleName: "assembly-cost-type" })

  const list = createRoute({
    ...base("read:assembly-cost-type", "get", "/organizations/{orgId}/assembly-cost-types", "listAssemblyCostTypes", "List assembly cost types (defaults are seeded on first use)"),
    request: { params: orgParam, query: AssemblyCostTypeListQuerySchema },
    responses: { 200: jsonOk("Cost types retrieved", AssemblyCostTypeListResponseSchema), ...common },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) => {
    const { orgId } = c.req.valid("param")
    return run(c, 200, await service.list(c.get("user").id, orgId, c.req.valid("query")))
  })

  const create = createRoute({
    ...base("create:assembly-cost-type", "post", "/organizations/{orgId}/assembly-cost-types", "createAssemblyCostType", "Create an assembly cost type"),
    request: { params: orgParam, body: { content: { "application/json": { schema: CreateAssemblyCostTypeSchema } } } },
    responses: { 201: jsonOk("Cost type created", AssemblyCostTypeDtoSchema), ...common },
  })
  router.use(honoPath(create.path), requireAuth)
  router.openapi(create, async (c) => {
    const { orgId } = c.req.valid("param")
    return run(c, 201, await service.create(c.get("user").id, orgId, c.req.valid("json")))
  })

  const get = createRoute({
    ...base("read:assembly-cost-type", "get", "/organizations/{orgId}/assembly-cost-types/{id}", "getAssemblyCostType", "Get an assembly cost type"),
    request: { params: ids },
    responses: { 200: jsonOk("Cost type retrieved", AssemblyCostTypeDtoSchema), ...common },
  })
  router.use(honoPath(get.path), requireAuth)
  router.openapi(get, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.get(c.get("user").id, orgId, id))
  })

  const update = createRoute({
    ...base("update:assembly-cost-type", "patch", "/organizations/{orgId}/assembly-cost-types/{id}", "updateAssemblyCostType", "Update an assembly cost type (activate or deactivate through isActive)"),
    request: { params: ids, body: { content: { "application/json": { schema: UpdateAssemblyCostTypeSchema } } } },
    responses: { 200: jsonOk("Cost type updated", AssemblyCostTypeDtoSchema), ...common },
  })
  router.use(honoPath(update.path), requireAuth)
  router.openapi(update, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.update(c.get("user").id, orgId, id, c.req.valid("json")))
  })

  const del = createRoute({
    ...base("delete:assembly-cost-type", "delete", "/organizations/{orgId}/assembly-cost-types/{id}", "deleteAssemblyCostType", "Delete a custom assembly cost type (defaults are protected)"),
    request: { params: ids },
    responses: { 200: jsonOk("Cost type deleted", z.object({ id: z.string().uuid() })), ...common },
  })
  router.use(honoPath(del.path), requireAuth)
  router.openapi(del, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.delete(c.get("user").id, orgId, id))
  })

  return router
}

export const assemblyCostTypeRoutes = createAssemblyCostTypeRoutes({ service: assemblyCostTypeService, requireAuth: defaultRequireAuth })
export default assemblyCostTypeRoutes
