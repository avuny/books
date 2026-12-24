import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { PosSaleErrorCode as Code, PosSaleSchema, RoleErrorCode } from "@avuny/contracts"
import type { MiddlewareHandler } from "hono"
import type { PermissionKey } from "@avuny/contracts"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { PosSaleService } from "../pos-sale.service.js"

export interface PosSaleRouteDeps {
  service: PosSaleService
  requireAuth: MiddlewareHandler
  requirePermission?: (permission: PermissionKey) => MiddlewareHandler
}

/**
 * The compensated 422 carries the refusing service's own message when there is one (#1855): a missing permission is
 * the one failure an admin can fix in a minute, and "ROLE_PERMISSION_DENIED" alone does not say which permission.
 */
const compensatedMessage = (code: string, detail?: string) => (detail ? `${code}: ${detail}` : code)

const body = (code: string, msg: string, sale?: unknown) => ({
  success: false as const,
  code,
  message: msg,
  type: "domain" as const,
  ...(sale ? { data: { sale } } : {}),
})

/**
 * Advance a quick sale by one step (#1549). A whole sale composes four posting lifecycles, which is more
 * database round trips than one Worker invocation may make, so the cashier's client drives it: create runs
 * the order, and each call here runs the next document. The response is the sale with its progress, and the
 * client keeps calling until the status is no longer PROCESSING.
 */
export const advancePosSaleRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: PosSaleRouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/pos-sales/{posSaleId}/advance",
    operationId: "advancePosSale",
    tags: ["pos-sale"],
    summary: "Run the next step of a quick sale",
    middleware: [requireAuth, requirePermission("create:sales-order")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), posSaleId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Step done, the sale carries its progress", PosSaleSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("No such sale", [Code.POS_SALE_NOT_FOUND]),
      409: jsonError("Conflict", [
        Code.POS_SALE_IDEMPOTENCY_CONFLICT,
        Code.POS_SALE_IN_PROGRESS,
        Code.POS_SALE_ALREADY_CANCELLED,
      ]),
      422: jsonError("The sale could not be made and was reversed", [
        Code.POS_SALE_COMPENSATED,
        Code.POS_SALE_STEP_FAILED,
      ]),
      503: jsonError("Temporary failure, send the same request again", [Code.POS_SALE_STEP_FAILED]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const user = c.get("user")
    const { orgId, posSaleId } = c.req.valid("param")
    const out = await service.advance(user.id, orgId, posSaleId)
    switch (out.kind) {
      case "COMPLETED":
      case "PROGRESS":
        return c.json({ success: true as const, data: out.sale }, 200) as never
      case "CONFLICT":
        return c.json(
          body(Code.POS_SALE_IDEMPOTENCY_CONFLICT, "This sale belongs to a different request"),
          409
        ) as never
      case "IN_PROGRESS":
        return c.json(body(Code.POS_SALE_IN_PROGRESS, "This sale is still being processed", out.sale), 409) as never
      case "CANCELLED":
        // A cancelled sale had its documents reversed, so there is no step left to run and nothing may post on it.
        return c.json(
          body(
            Code.POS_SALE_ALREADY_CANCELLED,
            "This sale was cancelled, so it cannot be continued. Start a new sale.",
            out.sale
          ),
          409
        ) as never
      case "RETRYABLE":
        return c.json(body(Code.POS_SALE_STEP_FAILED, out.code, out.sale), 503) as never
      case "INVALID":
        return c.json(body(out.code, out.code), out.code === Code.POS_SALE_NOT_FOUND ? 404 : 422) as never
      case "FORBIDDEN":
        // Refused by the grant preflight before the step ran (#1858); the message names the missing
        // grants in the shape the register already reads (#1888).
        return c.json(body(out.code, compensatedMessage(out.code, out.detail)), 403) as never
      default:
        return c.json(body(Code.POS_SALE_COMPENSATED, compensatedMessage(out.code, out.detail), out.sale), 422) as never
    }
  })

  return router
}
