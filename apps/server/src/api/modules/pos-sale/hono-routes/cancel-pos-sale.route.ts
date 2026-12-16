import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { PosSaleErrorCode as Code, PosSaleSchema, RoleErrorCode } from "@avuny/contracts"
import type { MiddlewareHandler } from "hono"
import type { PermissionKey } from "@avuny/contracts"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { PosSaleRouteDeps } from "./create-pos-sale.route.js"

const body = (code: string, msg: string, sale?: unknown) => ({
  success: false as const,
  code,
  message: msg,
  type: "domain" as const,
  ...(sale ? { data: { sale } } : {}),
})

/**
 * Cancel a quick sale from the register (#1613). Reverses every document the sale already posted, newest
 * first, and only then records the row as CANCELLED: a row that reads CANCELLED is a row whose documents are
 * reversed. A sale that completed is refused here, because it is reversed through its own invoice and payment,
 * and a repeat cancel returns the same cancelled sale instead of an error.
 *
 * A COMPENSATED sale is refused on purpose. It is already reversed, and its status carries the record of why:
 * the system reversed it after a terminal step failure. A cancel that overwrote it would delete the only
 * evidence an auditor has of that reason, so a non-terminal status is not the same as a cancellable one.
 *
 * The permission is the one that lets a cashier ring a sale: whoever may take the money may give it back.
 */
export const cancelPosSaleRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: PosSaleRouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/pos-sales/{posSaleId}/cancel",
    operationId: "cancelPosSale",
    tags: ["pos-sale"],
    summary: "Cancel a quick sale and reverse the documents it posted",
    middleware: [requireAuth, requirePermission("create:sales-order")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), posSaleId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Sale cancelled", PosSaleSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.POS_SALE_NOT_FOUND]),
      409: jsonError("The sale cannot be cancelled", [
        Code.POS_SALE_NOT_CANCELLABLE,
        Code.POS_SALE_IN_PROGRESS,
      ]),
      422: jsonError("The sale could not be reversed and was left as it was", [
        Code.POS_SALE_CANCEL_REVERSAL_FAILED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const user = c.get("user")
    const { orgId, posSaleId } = c.req.valid("param")
    const out = await service.cancel(user.id, orgId, posSaleId)
    switch (out.kind) {
      case "CANCELLED":
        return c.json({ success: true as const, data: out.sale }, 200) as never
      case "NOT_FOUND":
        return c.json(body(Code.POS_SALE_NOT_FOUND, "This sale does not exist"), 404) as never
      case "IN_PROGRESS":
        // A step of this sale is posting right now. Nothing was reversed, so the cashier retries when it settles.
        return c.json(
          body(Code.POS_SALE_IN_PROGRESS, "This sale is still being processed, try again in a moment"),
          409
        ) as never
      case "NOT_CANCELLABLE":
        return c.json(
          body(
            Code.POS_SALE_NOT_CANCELLABLE,
            "A completed sale is reversed through its own documents, not from the register"
          ),
          409
        ) as never
      default:
        return c.json(
          body(
            Code.POS_SALE_CANCEL_REVERSAL_FAILED,
            out.code,
            // The row was left as it was, so the caller keeps what it had rather than a half state.
            undefined
          ),
          422
        ) as never
    }
  })

  return router
}

export default cancelPosSaleRoute
