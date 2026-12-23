import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  CreatePosSaleSchema,
  PosSaleErrorCode as Code,
  PosSaleSchema,
  RoleErrorCode,
  TaxErrorCode,
} from "@avuny/contracts"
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
 * Quick sale: one call makes the order, delivery, invoice and payment. The cashier's own permissions apply to every
 * document, and the route itself needs the right to create sales orders, so a user without it never touches setup.
 * Retry with the same idempotencyKey: a finished sale is returned as is, an interrupted one resumes.
 *
 * The middleware gate below is only the first of the permissions a sale needs. Each document step runs as the cashier
 * against its own service, so the whole set is: `create:sales-order` (this route), `confirm:sales-order`,
 * `create:sales-delivery` + `post:sales-delivery`, `create:sales-invoice` + `post:sales-invoice`,
 * `create:customer-payment` + `post:customer-payment`, `read:sales-order` for the delivery step's order read and
 * `read:sales-invoice` for the payment step's invoice read. A role built for the register needs all of them;
 * #1855 measured this, and since #1858 the service checks the whole set before anything is written, so a cashier
 * missing one is refused up front with the missing grants named instead of stranding a draft document part-way.
 * The compensation path additionally needs `delete:*` on the four documents and `cancel:sales-order` / reverse
 * rights on each; whether a cashier must hold those is the owner's decision in #1858, so they are not preflighted.
 */
export const createPosSaleRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: PosSaleRouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/pos-sales",
    operationId: "createPosSale",
    tags: ["pos-sale"],
    summary:
      "Create a quick sale (order, delivery, invoice and payment in one call)",
    middleware: [requireAuth, requirePermission("create:sales-order")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: {
        content: { "application/json": { schema: CreatePosSaleSchema } },
      },
    },
    responses: {
      201: jsonOk("Sale completed", PosSaleSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      409: jsonError("Conflict", [
        Code.POS_SALE_IDEMPOTENCY_CONFLICT,
        Code.POS_SALE_IN_PROGRESS,
        Code.POS_SALE_ALREADY_CANCELLED,
      ]),
      422: jsonError("The sale could not be made and was reversed", [
        Code.POS_SALE_COMPENSATED,
        TaxErrorCode.TAX_CLASS_UNRESOLVED,
        TaxErrorCode.TAX_RULE_UNRESOLVED,
        TaxErrorCode.TAX_RULE_INVALID,
        TaxErrorCode.TAX_JURISDICTION_REQUIRED,
      ]),
      503: jsonError("Temporary failure, retry with the same key", [
        Code.POS_SALE_STEP_FAILED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const input = c.req.valid("json")
    const out = await service.create(user.id, orgId, input)
    switch (out.kind) {
      case "COMPLETED":
        return c.json({ success: true as const, data: out.sale }, 201) as never
      case "CONFLICT":
        return c.json(
          body(
            Code.POS_SALE_IDEMPOTENCY_CONFLICT,
            "This key was used for a different sale"
          ),
          409
        ) as never
      case "PROGRESS":
        // The sale exists and its first document is posted; the client sends the next step to /advance (#1549).
        return c.json({ success: true as const, data: out.sale }, 201) as never
      case "IN_PROGRESS":
        return c.json(
          body(
            Code.POS_SALE_IN_PROGRESS,
            "This sale is still being processed",
            out.sale
          ),
          409
        ) as never
      case "CANCELLED":
        // The same key resolves to a sale a cashier cancelled. Its documents are reversed, so nothing is posted.
        return c.json(
          body(
            Code.POS_SALE_ALREADY_CANCELLED,
            "This sale was cancelled, so it cannot be continued. Start a new sale.",
            out.sale
          ),
          409
        ) as never
      case "RETRYABLE":
        return c.json(
          body(Code.POS_SALE_STEP_FAILED, out.code, out.sale),
          503
        ) as never
      case "INVALID":
        return c.json(body(out.code, out.code), 422) as never
      case "FORBIDDEN":
        // Refused by the grant preflight before anything was written (#1858); the message names the
        // missing grants in the shape the register already reads (#1888).
        return c.json(
          body(out.code, compensatedMessage(out.code, out.detail)),
          403
        ) as never
      default:
        return c.json(
          body(Code.POS_SALE_COMPENSATED, compensatedMessage(out.code, out.detail), out.sale),
          422
        ) as never
    }
  })

  return router
}
