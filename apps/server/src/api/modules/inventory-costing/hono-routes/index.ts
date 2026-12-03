import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import type { MiddlewareHandler } from "hono"
import { InventoryCostingErrorCode as Code, RoleErrorCode, type PermissionKey } from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requireAuth as defaultRequireAuth } from "../../auth/index.js"
import { activityLogService } from "../../activity-log/index.js"
import { permissionChecker, roleErrorsHttpMap } from "../../role/index.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { createInventoryCostingApi, type InventoryCostingApi } from "../inventory-costing.api.js"
import { getInventoryCostingConversion } from "../deps.js"

export interface RouteDeps {
  service: InventoryCostingApi
  requireAuth: MiddlewareHandler
  requirePermission?: (permission: PermissionKey) => MiddlewareHandler
}

const errorMap = { ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED } as unknown as Record<
  RoleErrorCode,
  (typeof roleErrorsHttpMap)["ROLE_PERMISSION_DENIED"]
>

const DriftRowSchema = z.object({
  inventoryItemId: z.string(),
  locationId: z.string(),
  onHandQty: z.string(),
  layerQty: z.string(),
  differenceQty: z.string(),
})
/** Success: converted now, or already weighted average (converted false). */
const ConvertedSchema = z.object({
  converted: z.boolean(),
  method: z.literal("weighted_average"),
  qty: z.string(),
  valueMinor: z.string(),
  poolId: z.string().nullable(),
})
const ReadinessSchema = z.object({
  notReady: z.array(
    z.object({
      itemId: z.string(),
      name: z.string(),
      onHandQty: z.string(),
      poolQty: z.string(),
      layerQty: z.string(),
      problem: z.enum(["NO_POOL", "POOL_DIFFERS_FROM_STOCK"]),
    })
  ),
  flaggedLayers: z.number(),
})

const refusalSchema = z.object({
  success: z.literal(false),
  error: z.string(),
  msg: z.string(),
  drift: z.array(DriftRowSchema).optional(),
})

export const createInventoryCostingRoutes = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const convertRoute = createRoute({
    method: "post",
    path: "/organizations/{orgId}/inventory-costing/items/{itemId}/convert-valuation-method",
    operationId: "convertItemValuationMethod",
    tags: ["inventory-costing"],
    summary: "Convert an item from FIFO to weighted average costing",
    middleware: [requireAuth, requirePermission("convert:inventory-costing")] as const,
    request: { params: z.object({ orgId: z.string().uuid(), itemId: z.string().uuid() }) },
    responses: {
      200: jsonOk("Converted, or already weighted average", ConvertedSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      409: {
        description: "Stock and cost records differ (drift report), or the cost records are not in a state to convert",
        content: { "application/json": { schema: refusalSchema } },
      },
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(convertRoute.path), requireAuth)
  router.openapi(convertRoute, async (c) => {
    const user = c.get("user")
    const { orgId, itemId } = c.req.valid("param")
    const result = await service.convert(user.id, orgId, itemId)
    if (!result.success) {
      return handleResult({ c, result, successStatus: 200, errorMap, errorTrans: trans({ lang: getRequestLocale() }), moduleName: "inventory-costing" }) as never
    }
    const r = result.data
    if (r.ok) {
      const { ok: _ok, ...data } = r
      return c.json({ success: true as const, data }, 200)
    }
    return c.json({ success: false as const, error: r.error, msg: r.msg, drift: r.drift }, 409)
  })

  const readinessRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/inventory-costing/readiness",
    operationId: "getInventoryCostingReadiness",
    tags: ["inventory-costing"],
    summary: "Weighted average items that are not ready, and flag legacy zero value layers for review",
    middleware: [requireAuth, requirePermission("read:inventory-costing")] as const,
    request: { params: z.object({ orgId: z.string().uuid() }) },
    responses: {
      200: jsonOk("Readiness report", ReadinessSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(readinessRoute.path), requireAuth)
  router.openapi(readinessRoute, async (c) => {
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const result = await service.readiness(user.id, orgId)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans: trans({ lang: getRequestLocale() }), moduleName: "inventory-costing" }) as never
  })

  return router
}

export const inventoryCostingRoutes = createInventoryCostingRoutes({
  service: createInventoryCostingApi({
    conversion: getInventoryCostingConversion(),
    permissions: permissionChecker,
    activityLog: { record: (entry) => activityLogService.log(entry as never) },
  }),
  requireAuth: defaultRequireAuth,
})

export default inventoryCostingRoutes
