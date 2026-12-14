import { createRoute } from "@hono/zod-openapi"
import type { MiddlewareHandler } from "hono"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  AssemblyOrderDetailDtoSchema,
  AssemblyOrderErrorCode as Code,
  AssemblyOrderListQuerySchema,
  AssemblyOrderListResponseSchema,
  AssemblyPreviewResponseSchema,
  CreateAssemblyOrderSchema,
  AssemblyComponentUsageQuerySchema,
  AssemblyComponentUsageResponseSchema,
  AssemblyCostBreakdownResponseSchema,
  AssemblyAbsorptionQuerySchema,
  AssemblyAbsorptionResponseSchema,
  AssemblyOrdersSummaryQuerySchema,
  AssemblyOrdersSummaryResponseSchema,
  AssemblyReconciliationResponseSchema,
  AssemblyTraceResponseSchema,
  PreviewAssemblyOrderSchema,
  ReverseAssemblyOrderSchema,
  RoleErrorCode,
  UpdateAssemblyOrderSchema,
  type PermissionKey,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { requireAuth as defaultRequireAuth } from "../../auth/index.js"
import { assemblyOrderErrorMap } from "../assembly-order.error-map.js"
import { assemblyOrderService } from "../deps.js"
import { getAssemblyReconciliation } from "../reports/deps.js"
import type { AssemblyReconciliation } from "../reports/reports.service.js"
import type { AssemblyOrderService } from "../assembly-order.service.js"

export interface RouteDeps {
  service: AssemblyOrderService
  requireAuth: MiddlewareHandler
  requirePermission?: (permission: PermissionKey) => MiddlewareHandler
  /** Read only reconciliation and reports (SPEC section 10). Defaults to the real one. */
  reports?: Pick<
    AssemblyReconciliation,
    "reconciliation" | "ordersSummary" | "costBreakdown" | "componentUsage" | "absorption"
  >
}

const errorMap = assemblyOrderErrorMap as any

const NOT_FOUND: [string, ...string[]] = [Code.ASSEMBLY_ORDER_NOT_FOUND, Code.ASSEMBLY_BOM_NOT_FOUND]
const CONFLICT: [string, ...string[]] = [
  Code.ASSEMBLY_ORDER_NOT_DRAFT,
  Code.ASSEMBLY_ORDER_NUMBER_TAKEN,
  Code.ASSEMBLY_ORDER_NOT_POSTED,
  Code.ASSEMBLY_ORDER_ALREADY_REVERSED,
]
const UNPROCESSABLE: [string, ...string[]] = [
  Code.ASSEMBLY_OUTPUT_ITEM_NOT_ASSEMBLABLE,
  Code.ASSEMBLY_OUTPUT_COUNT_INVALID,
  Code.ASSEMBLY_COMPONENT_ITEM_INVALID,
  Code.ASSEMBLY_COMPONENT_DUPLICATE,
  Code.ASSEMBLY_OUTPUT_IS_COMPONENT,
  Code.ASSEMBLY_TOO_MANY_COMPONENTS,
  Code.ASSEMBLY_TOO_MANY_LINES,
  Code.ASSEMBLY_TOO_MANY_COST_LINES,
  Code.ASSEMBLY_WAREHOUSE_MISMATCH,
  Code.ASSEMBLY_BOM_OUTPUT_MISMATCH,
  Code.ASSEMBLY_INSUFFICIENT_STOCK,
  Code.ASSEMBLY_BATCH_UNAVAILABLE,
  Code.ASSEMBLY_COMPONENT_UNCOSTED,
  Code.ASSEMBLY_CURRENCY_MISMATCH,
  Code.ASSEMBLY_COST_TYPE_INVALID,
  Code.ASSEMBLY_COST_LINE_AMOUNT_MISMATCH,
  Code.ASSEMBLY_OUTPUT_BATCH_REQUIRED,
  Code.ASSEMBLY_OUTPUT_EXPIRY_REQUIRED,
  Code.ASSEMBLY_OUTPUT_EXPIRY_AFTER_COMPONENT,
  Code.ASSEMBLY_PERIOD_CLOSED,
  Code.ASSEMBLY_DATE_IN_FUTURE,
  Code.ASSEMBLY_JOURNAL_FAILED,
  Code.ASSEMBLY_OUTPUT_ALREADY_USED,
  Code.ASSEMBLY_MAPPING_MISSING,
]

const orgParam = z.object({ orgId: z.string().uuid() })
const ids = z.object({ orgId: z.string().uuid(), id: z.string().uuid() })

export const createAssemblyOrderRoutes = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
  reports,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const base = (permission: PermissionKey, method: "get" | "post" | "patch" | "delete", path: string, operationId: string, summary: string) =>
    ({ method, path, operationId, tags: ["assembly-orders"] as string[], summary, middleware: [requireAuth, requirePermission(permission)] as MiddlewareHandler[] })
  const common = {
    403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
    404: jsonError("Not found", NOT_FOUND),
    409: jsonError("Conflict", CONFLICT),
    422: jsonError("Unprocessable", UNPROCESSABLE),
    ...globalErrorResponses,
  }
  const run = async (c: any, status: 200 | 201, result: any): Promise<any> =>
    handleResult({ c, result, successStatus: status, errorMap, errorTrans: trans({ lang: getRequestLocale() }), moduleName: "assembly-order" })

  const list = createRoute({
    ...base("read:assembly-order", "get", "/organizations/{orgId}/assembly-orders", "listAssemblyOrders", "List assembly orders"),
    request: { params: orgParam, query: AssemblyOrderListQuerySchema },
    responses: { 200: jsonOk("Assembly orders retrieved", AssemblyOrderListResponseSchema), ...common },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) => {
    const { orgId } = c.req.valid("param")
    return run(c, 200, await service.list(c.get("user").id, orgId, c.req.valid("query")))
  })

  const create = createRoute({
    ...base("create:assembly-order", "post", "/organizations/{orgId}/assembly-orders", "createAssemblyOrder", "Create a draft assembly order"),
    request: { params: orgParam, body: { content: { "application/json": { schema: CreateAssemblyOrderSchema } } } },
    responses: { 201: jsonOk("Assembly order created", AssemblyOrderDetailDtoSchema), ...common },
  })
  router.use(honoPath(create.path), requireAuth)
  router.openapi(create, async (c) => {
    const { orgId } = c.req.valid("param")
    return run(c, 201, await service.create(c.get("user").id, orgId, c.req.valid("json")))
  })

  const preview = createRoute({
    ...base("read:assembly-order", "post", "/organizations/{orgId}/assembly-orders/preview", "previewAssemblyOrder", "Scale a bill of materials and estimate the cost without saving"),
    request: { params: orgParam, body: { content: { "application/json": { schema: PreviewAssemblyOrderSchema } } } },
    responses: { 200: jsonOk("Estimate computed", AssemblyPreviewResponseSchema), ...common },
  })
  router.use(honoPath(preview.path), requireAuth)
  router.openapi(preview, async (c) => {
    const { orgId } = c.req.valid("param")
    return run(c, 200, await service.preview(c.get("user").id, orgId, c.req.valid("json")))
  })

  const reconciliationRoute = createRoute({
    ...base("read:assembly-order", "get", "/organizations/{orgId}/assembly-orders/reconciliation", "getAssemblyOrderReconciliation", "Run the assembly reconciliation invariants I1 to I6 (read only)"),
    request: { params: orgParam },
    responses: { 200: jsonOk("Reconciliation result", AssemblyReconciliationResponseSchema), ...common },
  })
  router.use(honoPath(reconciliationRoute.path), requireAuth)
  router.openapi(reconciliationRoute, async (c) => {
    const { orgId } = c.req.valid("param")
    const reportsService = reports ?? getAssemblyReconciliation()
    return run(c, 200, await reportsService.reconciliation(c.get("user").id, orgId))
  })

  const ordersSummary = createRoute({
    ...base("read:assembly-order", "get", "/organizations/{orgId}/assembly-orders/reports/orders-summary", "getAssemblyOrdersSummary", "Assembly orders by status and warehouse for a date range (read only)"),
    request: { params: orgParam, query: AssemblyOrdersSummaryQuerySchema },
    responses: { 200: jsonOk("Orders summary", AssemblyOrdersSummaryResponseSchema), ...common },
  })
  router.use(honoPath(ordersSummary.path), requireAuth)
  router.openapi(ordersSummary, async (c) => {
    const { orgId } = c.req.valid("param")
    const reportsService = reports ?? getAssemblyReconciliation()
    return run(c, 200, await reportsService.ordersSummary(c.get("user").id, orgId, c.req.valid("query")))
  })

  const componentUsage = createRoute({
    ...base("read:assembly-order", "get", "/organizations/{orgId}/assembly-orders/reports/component-usage", "getAssemblyComponentUsage", "Component usage by item and period with yield variance (read only)"),
    request: { params: orgParam, query: AssemblyComponentUsageQuerySchema },
    responses: { 200: jsonOk("Component usage", AssemblyComponentUsageResponseSchema), ...common },
  })
  router.use(honoPath(componentUsage.path), requireAuth)
  router.openapi(componentUsage, async (c) => {
    const { orgId } = c.req.valid("param")
    const reportsService = reports ?? getAssemblyReconciliation()
    return run(c, 200, await reportsService.componentUsage(c.get("user").id, orgId, c.req.valid("query")))
  })

  const absorption = createRoute({
    ...base("read:assembly-order", "get", "/organizations/{orgId}/assembly-orders/reports/absorption", "getAssemblyAbsorption", "Absorbed versus actual cost for a period, with the absorption account check (read only)"),
    request: { params: orgParam, query: AssemblyAbsorptionQuerySchema },
    responses: { 200: jsonOk("Absorbed versus actual", AssemblyAbsorptionResponseSchema), ...common },
  })
  router.use(honoPath(absorption.path), requireAuth)
  router.openapi(absorption, async (c) => {
    const { orgId } = c.req.valid("param")
    const reportsService = reports ?? getAssemblyReconciliation()
    return run(c, 200, await reportsService.absorption(c.get("user").id, orgId, c.req.valid("query")))
  })

  const costBreakdown = createRoute({
    ...base("read:assembly-order", "get", "/organizations/{orgId}/assembly-orders/{id}/cost-breakdown", "getAssemblyOrderCostBreakdown", "Cost breakdown of one order: materials, additional cost and cost per unit (read only)"),
    request: { params: ids },
    responses: { 200: jsonOk("Cost breakdown", AssemblyCostBreakdownResponseSchema), ...common },
  })
  router.use(honoPath(costBreakdown.path), requireAuth)
  router.openapi(costBreakdown, async (c) => {
    const { orgId, id } = c.req.valid("param")
    const reportsService = reports ?? getAssemblyReconciliation()
    return run(c, 200, await reportsService.costBreakdown(c.get("user").id, orgId, id))
  })

  const get = createRoute({
    ...base("read:assembly-order", "get", "/organizations/{orgId}/assembly-orders/{id}", "getAssemblyOrder", "Get an assembly order with its lines"),
    request: { params: ids },
    responses: { 200: jsonOk("Assembly order retrieved", AssemblyOrderDetailDtoSchema), ...common },
  })
  router.use(honoPath(get.path), requireAuth)
  router.openapi(get, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.get(c.get("user").id, orgId, id))
  })

  const update = createRoute({
    ...base("update:assembly-order", "patch", "/organizations/{orgId}/assembly-orders/{id}", "updateAssemblyOrder", "Update a draft assembly order (lines replace as a set)"),
    request: { params: ids, body: { content: { "application/json": { schema: UpdateAssemblyOrderSchema } } } },
    responses: { 200: jsonOk("Assembly order updated", AssemblyOrderDetailDtoSchema), ...common },
  })
  router.use(honoPath(update.path), requireAuth)
  router.openapi(update, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.update(c.get("user").id, orgId, id, c.req.valid("json")))
  })

  const del = createRoute({
    ...base("delete:assembly-order", "delete", "/organizations/{orgId}/assembly-orders/{id}", "deleteAssemblyOrder", "Delete a draft assembly order"),
    request: { params: ids },
    responses: { 200: jsonOk("Assembly order deleted", z.object({ id: z.string().uuid() })), ...common },
  })
  router.use(honoPath(del.path), requireAuth)
  router.openapi(del, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.delete(c.get("user").id, orgId, id))
  })

  const cancel = createRoute({
    ...base("cancel:assembly-order", "post", "/organizations/{orgId}/assembly-orders/{id}/cancel", "cancelAssemblyOrder", "Cancel a draft assembly order"),
    request: { params: ids },
    responses: { 200: jsonOk("Assembly order cancelled", AssemblyOrderDetailDtoSchema), ...common },
  })
  router.use(honoPath(cancel.path), requireAuth)
  router.openapi(cancel, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.cancel(c.get("user").id, orgId, id))
  })

  const postOrder = createRoute({
    ...base("post:assembly-order", "post", "/organizations/{orgId}/assembly-orders/{id}/post", "postAssemblyOrder", "Post a draft assembly order (consume, produce, journal)"),
    request: { params: ids },
    responses: { 200: jsonOk("Assembly order posted", AssemblyOrderDetailDtoSchema), ...common },
  })
  router.use(honoPath(postOrder.path), requireAuth)
  router.openapi(postOrder, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.post(c.get("user").id, orgId, id))
  })

  const reverse = createRoute({
    ...base("reverse:assembly-order", "post", "/organizations/{orgId}/assembly-orders/{id}/reverse", "reverseAssemblyOrder", "Reverse a posted assembly order (whole output must be untouched)"),
    request: { params: ids, body: { content: { "application/json": { schema: ReverseAssemblyOrderSchema } } } },
    responses: { 200: jsonOk("Assembly order reversed", AssemblyOrderDetailDtoSchema), ...common },
  })
  router.use(honoPath(reverse.path), requireAuth)
  router.openapi(reverse, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.reverse(c.get("user").id, orgId, id, c.req.valid("json")))
  })

  const trace = createRoute({
    ...base("read:assembly-order", "get", "/organizations/{orgId}/assembly-orders/{id}/trace", "traceAssemblyOrder", "Component batches that went into the produced batch"),
    request: { params: ids },
    responses: { 200: jsonOk("Trace retrieved", AssemblyTraceResponseSchema), ...common },
  })
  router.use(honoPath(trace.path), requireAuth)
  router.openapi(trace, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.trace(c.get("user").id, orgId, id))
  })

  return router
}

export const assemblyOrderRoutes = createAssemblyOrderRoutes({ service: assemblyOrderService, requireAuth: defaultRequireAuth })
export default assemblyOrderRoutes
