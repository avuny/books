import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale } from "@avuny/hono"
import {
  ModePlatformQuerySchema,
  NavigationResponseSchema,
} from "@avuny/contracts"
import { createResponseSchema, globalErrorResponses } from "@avuny/utils"
import { navigationService, type NavigationService } from "../navigation.service.js"
import { requireAuth } from "../../auth/index.js"

const NavigationOrgParamsSchema = z.object({ orgId: z.string().uuid() })

export const createGetNavigationRoute = (
  service: NavigationService = navigationService
) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/{orgId}/navigation",
    operationId: "getMyNavigation",
    tags: ["navigation"],
    summary:
      "Get the mode-aware navigation visible to the current user in an organization",
    middleware: [requireAuth] as const,
    request: {
      params: NavigationOrgParamsSchema,
      query: ModePlatformQuerySchema,
    },
    responses: {
      200: {
        description: "Navigation retrieved successfully",
        content: {
          "application/json": {
            schema: createResponseSchema(NavigationResponseSchema),
          },
        },
      },
      ...globalErrorResponses,
    },
  })

  router.use("/:orgId/navigation", requireAuth)

  router.openapi(route, async (c) => {
    const lang = getRequestLocale()
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const { platform } = c.req.valid("query")

    const result = await service.getForUser({
      userId: user.id,
      orgId,
      lang,
      platform,
    })

    // This service cannot fail with a domain error (Result<..., never>).
    if (!result.success) throw new Error("getForUser cannot fail")

    // Personalized navigation: never let a shared cache store it (SPEC 7.4).
    c.header("Cache-Control", "private, no-store")

    return c.json({ success: true as const, data: result.data }, 200)
  })

  return router
}

export default createGetNavigationRoute
