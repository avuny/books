import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { requirePermission as defaultRequirePermission } from "../role.middleware.js"
import { honoPath, jsonError, jsonOk } from "./_shared.js"
import { RoleErrorCode as Code, RoleModeCatalogResponseSchema } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

/**
 * What the role editor's Mode Access section reads (#735). It is a sibling of the static permission
 * catalog rather than an addition to it: that route is organization-free and cannot fail, and this
 * one reads the organization's assignments, so it carries `{orgId}` the way every other role route
 * does and can answer "the read failed" without pretending the organization has no modes.
 */
export const roleModeCatalogRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/roles/permissions/mode-catalog",
    operationId: "getRoleModeCatalog",
    tags: ["role"],
    summary: "Every permission and the organization's own modes a role can be granted",
    middleware: [requireAuth, requirePermission("read:role")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Permission and mode catalog", RoleModeCatalogResponseSchema),
      403: jsonError("Forbidden", [Code.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const { orgId } = c.req.valid("param")
    const result = await service.getModeCatalog(orgId)
    if (!result.success) throw new Error("getModeCatalog cannot fail")
    return c.json({ success: true, data: result.data }, 200)
  })

  return router
}

export default roleModeCatalogRoute
