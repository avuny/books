import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import type { MiddlewareHandler } from "hono"
import {
  CostLedgerQuerySchema,
  CostLedgerResponseSchema,
  InventoryReconciliationResponseSchema,
  LegacyReviewResponseSchema,
  RoleErrorCode,
  ValuationQuerySchema,
  ValuationReportResponseSchema,
  type PermissionKey,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requireAuth as defaultRequireAuth } from "../../auth/index.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { getInventoryCostingReports } from "./deps.js"
import type { InventoryCostingReports } from "./reports.service.js"

export interface ReportsRouteDeps {
  service: Pick<InventoryCostingReports, "reconciliation" | "valuation" | "ledger" | "legacyReview">
  requireAuth: MiddlewareHandler
  requirePermission?: (permission: PermissionKey) => MiddlewareHandler
}

const errorMap = { ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED } as unknown as Record<
  RoleErrorCode,
  (typeof roleErrorsHttpMap)["ROLE_PERMISSION_DENIED"]
>

const orgParams = z.object({ orgId: z.string().uuid() })
const PagingSchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
})

/** Read only inventory costing reports (SPEC 7.2, section 10). All need `read:inventory-costing`. */
export const createInventoryCostingReportRoutes = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: ReportsRouteDeps) => {
  const router = createOpenAPIRouter()
  const handle = (c: never, result: never) =>
    handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans: trans({ lang: getRequestLocale() }),
      moduleName: "inventory-costing",
    }) as never

  const reconciliationRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/inventory-costing/reconciliation",
    operationId: "getInventoryCostingReconciliation",
    tags: ["inventory-costing"],
    summary: "Run the cost reconciliation invariants I1 to I7 (read only)",
    middleware: [requireAuth, requirePermission("read:inventory-costing")] as const,
    request: { params: orgParams },
    responses: {
      200: jsonOk("Reconciliation result", InventoryReconciliationResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(reconciliationRoute.path), requireAuth)
  router.openapi(reconciliationRoute, async (c) => {
    const { orgId } = c.req.valid("param")
    return handle(c as never, (await service.reconciliation(c.get("user").id, orgId)) as never)
  })

  const valuationRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/inventory-costing/valuation",
    operationId: "getInventoryCostingValuation",
    tags: ["inventory-costing"],
    summary: "Stock valuation by item (item, method, warehouse, as of date)",
    middleware: [requireAuth, requirePermission("read:inventory-costing")] as const,
    request: { params: orgParams, query: ValuationQuerySchema },
    responses: {
      200: jsonOk("Valuation report", ValuationReportResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(valuationRoute.path), requireAuth)
  router.openapi(valuationRoute, async (c) => {
    const { orgId } = c.req.valid("param")
    return handle(c as never, (await service.valuation(c.get("user").id, orgId, c.req.valid("query"))) as never)
  })

  const ledgerRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/inventory-costing/ledger",
    operationId: "getInventoryCostingLedger",
    tags: ["inventory-costing"],
    summary: "Weighted average cost ledger (entries), with zero cost and backdated filters",
    middleware: [requireAuth, requirePermission("read:inventory-costing")] as const,
    request: { params: orgParams, query: CostLedgerQuerySchema },
    responses: {
      200: jsonOk("Cost ledger", CostLedgerResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(ledgerRoute.path), requireAuth)
  router.openapi(ledgerRoute, async (c) => {
    const { orgId } = c.req.valid("param")
    return handle(c as never, (await service.ledger(c.get("user").id, orgId, c.req.valid("query"))) as never)
  })

  const legacyRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/inventory-costing/legacy-review",
    operationId: "getInventoryCostingLegacyReview",
    tags: ["inventory-costing"],
    summary: "FIFO layers with no cost source or flagged for review",
    middleware: [requireAuth, requirePermission("read:inventory-costing")] as const,
    request: { params: orgParams, query: PagingSchema },
    responses: {
      200: jsonOk("Legacy review list", LegacyReviewResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(legacyRoute.path), requireAuth)
  router.openapi(legacyRoute, async (c) => {
    const { orgId } = c.req.valid("param")
    const { limit, offset } = c.req.valid("query")
    return handle(c as never, (await service.legacyReview(c.get("user").id, orgId, limit, offset)) as never)
  })

  return router
}

export const inventoryCostingReportRoutes = createInventoryCostingReportRoutes({
  service: getInventoryCostingReports(),
  requireAuth: defaultRequireAuth,
})

export default inventoryCostingReportRoutes
