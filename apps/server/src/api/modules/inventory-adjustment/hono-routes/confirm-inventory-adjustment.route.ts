import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  InventoryAdjustmentDtoSchema,
  InventoryAdjustmentErrorCode as Code,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { inventoryAdjustmentErrorMap as errorMap } from "../inventory-adjustment.error-map.js"
import type { RouteDeps } from "./module-routes.types.js"

// The complete module error map, not a route-local subset: confirm can return codes the
// old local map omitted (INVENTORY_ADJUSTMENT_COST_REQUIRED, INVENTORY_ADJUSTMENT_JOURNAL_FAILED),
// and the `as unknown as Record<...>` cast asserted completeness, so the omission surfaced
// only as a generic 500 at runtime (#1473). The module map is built from a
// `satisfies Record<InventoryAdjustmentErrorCode, ErrorMeta>` table, so a missing code is
// a compile error there instead.

export const confirmInventoryAdjustmentRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/inventory-adjustments/{id}/confirm",
    operationId: "confirmInventoryAdjustment",
    tags: ["inventory-adjustment"],
    summary: "Confirm and post an inventory adjustment",
    middleware: [requireAuth, requirePermission("confirm:inventory-adjustment")] as const,
    request: {
      params: z.object({
        orgId: z.string().uuid(),
        id: z.string().uuid(),
      }),
    },
    responses: {
      200: jsonOk("Inventory adjustment confirmed", InventoryAdjustmentDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.INVENTORY_ADJUSTMENT_NOT_FOUND]),
      409: jsonError("Conflict", [
        Code.INVENTORY_ADJUSTMENT_ALREADY_CONFIRMED,
        Code.INVENTORY_ADJUSTMENT_ALREADY_CANCELLED,
        Code.INVENTORY_ADJUSTMENT_STALE_COUNT,
      ]),
      422: jsonError("Invalid request", [
        Code.INVENTORY_ADJUSTMENT_REASON_INACTIVE,
        Code.INVENTORY_ADJUSTMENT_NO_LINES,
        Code.INVENTORY_ADJUSTMENT_NO_DIFFERENCE,
        Code.INVENTORY_ADJUSTMENT_DIRECTION_MISMATCH,
        Code.INVENTORY_ADJUSTMENT_INSUFFICIENT_STOCK,
        Code.INVENTORY_ADJUSTMENT_RESERVATION_VIOLATION,
        Code.INVENTORY_ADJUSTMENT_COST_NOT_DETERMINABLE,
        Code.INVENTORY_ADJUSTMENT_COST_REQUIRED,
        Code.INVENTORY_ADJUSTMENT_JOURNAL_FAILED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, id } = c.req.valid("param")

    const result = await service.confirm(user.id, orgId, id)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "inventory-adjustment",
    })
  })

  return router
}

export default confirmInventoryAdjustmentRoute
