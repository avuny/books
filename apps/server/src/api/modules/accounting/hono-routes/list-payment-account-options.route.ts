import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  OptionListResponseSchema,
  PaymentAccountOptionsSchema,
  RoleErrorCode,
} from "@avuny/contracts"
import { requirePermission as defaultRequirePermission } from "../../role/index.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import type { RouteDeps } from "./module-routes.types.js"

/**
 * The payout picker's source (#2049). The resource is a chart account the
 * organization marked as cash or bank, so this lives beside the account list
 * rather than in the module that consumes it, and it is gated on the same
 * permission as that list.
 */
export const listPaymentAccountOptionsRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/payment-accounts/options",
    operationId: "listPaymentAccountOptions",
    tags: ["accounting"],
    summary:
      "Search the accounts marked as cash or bank for a payout picker: id and a composed label, cursor-paginated newest first",
    middleware: [requireAuth, requirePermission("read:accounting")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: PaymentAccountOptionsSchema,
    },
    responses: {
      200: jsonOk("Payment account options retrieved", OptionListResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const { orgId } = c.req.valid("param")
    const query = c.req.valid("query")

    const result = await service.listPaymentAccountOptions(orgId, query)
    if (!result.success) throw new Error("this read cannot fail")
    return c.json({ success: true, data: result.data }, 200)
  })

  return router
}

export default listPaymentAccountOptionsRoute
