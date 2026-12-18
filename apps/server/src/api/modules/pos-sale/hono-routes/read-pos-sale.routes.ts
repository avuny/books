import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { PosSaleErrorCode as Code, PosSaleListSchema, PosSaleReceiptSchema, RoleErrorCode } from "@avuny/contracts"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { PosSaleRouteDeps } from "./create-pos-sale.route.js"

const err = (code: string, message: string) => ({ success: false as const, code, message, type: "domain" as const })

/** Sales history and the reprintable receipt. Both need the right to read sales invoices. */
export const readPosSaleRoutes = ({ service, requireAuth, requirePermission = defaultRequirePermission }: PosSaleRouteDeps) => {
  const router = createOpenAPIRouter()

  const listRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/pos-sales",
    operationId: "listPosSales",
    tags: ["pos-sale"],
    summary: "List quick sales, newest first",
    middleware: [requireAuth, requirePermission("read:sales-invoice")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }),
    },
    responses: {
      200: jsonOk("Quick sales", PosSaleListSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })

  const receiptRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/pos-sales/{posSaleId}/receipt",
    operationId: "getPosSaleReceipt",
    tags: ["pos-sale"],
    summary: "Receipt of a completed quick sale (for printing and reprinting)",
    middleware: [requireAuth, requirePermission("read:sales-invoice")] as const,
    request: { params: z.object({ orgId: z.string().uuid(), posSaleId: z.string().uuid() }) },
    responses: {
      200: jsonOk("Receipt", PosSaleReceiptSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.POS_SALE_NOT_FOUND]),
      409: jsonError("The sale is not completed", [Code.POS_SALE_IN_PROGRESS]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(listRoute.path), requireAuth)
  router.use(honoPath(receiptRoute.path), requireAuth)

  router.openapi(listRoute, async (c) => {
    const { orgId } = c.req.valid("param")
    const { limit } = c.req.valid("query")
    return c.json({ success: true as const, data: await service.list(orgId, limit) }, 200) as never
  })

  router.openapi(receiptRoute, async (c) => {
    const user = c.get("user")
    const { orgId, posSaleId } = c.req.valid("param")
    const out = await service.receipt(user.id, orgId, posSaleId)
    if ("error" in out) {
      if (out.error === "NOT_FOUND") return c.json(err(Code.POS_SALE_NOT_FOUND, "Sale not found"), 404) as never
      if (out.error === "NOT_COMPLETED") return c.json(err(Code.POS_SALE_IN_PROGRESS, "The sale is not completed"), 409) as never
      return c.json(err(Code.POS_SALE_NOT_FOUND, "Receipt data is not available"), 404) as never
    }
    return c.json({ success: true as const, data: out }, 200) as never
  })

  return router
}
