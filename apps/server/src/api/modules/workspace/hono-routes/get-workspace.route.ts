import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale } from "@avuny/hono"
import { ModeWorkspaceResponseSchema } from "@avuny/contracts"
import { createResponseSchema, globalErrorResponses } from "@avuny/utils"
import { workspaceService, type WorkspaceService } from "../workspace.service.js"
import { requireAuth } from "../../auth/index.js"

const WorkspaceOrgParamsSchema = z.object({ orgId: z.string().uuid() })
const WorkspaceQuerySchema = z.object({
  /** The mode the client wants. Resolved against what the member may actually open. */
  mode: z.string().min(1).max(64).optional(),
})

export const createGetWorkspaceRoute = (service: WorkspaceService = workspaceService) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/{orgId}/workspace",
    operationId: "getMyWorkspace",
    tags: ["workspace"],
    summary:
      "Get the modes, destinations and widgets the current user can open in an organization",
    middleware: [requireAuth] as const,
    request: {
      params: WorkspaceOrgParamsSchema,
      query: WorkspaceQuerySchema,
    },
    responses: {
      200: {
        description: "Workspace retrieved successfully",
        content: {
          "application/json": {
            schema: createResponseSchema(ModeWorkspaceResponseSchema),
          },
        },
      },
      ...globalErrorResponses,
    },
  })

  router.use("/:orgId/workspace", requireAuth)

  router.openapi(route, async (c) => {
    const lang = getRequestLocale() === "ar" ? "ar" : "en"
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const { mode } = c.req.valid("query")

    const result = await service.getForUser({
      userId: user.id,
      orgId,
      lang,
      requestedModeId: mode,
    })

    if (!result.success) throw new Error("getForUser cannot fail")

    // Personalized: a mode list is per member and per permission, so no shared cache may store it.
    c.header("Cache-Control", "private, no-store")

    return c.json({ success: true as const, data: result.data }, 200)
  })

  return router
}

export default createGetWorkspaceRoute
