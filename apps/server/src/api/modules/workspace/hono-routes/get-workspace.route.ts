import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { ModeWorkspaceResponseSchema, RoleErrorCode } from "@avuny/contracts"
import { createResponseSchema, globalErrorResponses } from "@avuny/utils"
import { workspaceService, type WorkspaceService } from "../workspace.service.js"
import { requireAuth } from "../../auth/index.js"
import { jsonError } from "../../shared/route-helpers.js"
import { roleErrorsHttpMap } from "../../role/role.errors.js"
import { trans } from "../../../intl/i18next.js"

const WorkspaceOrgParamsSchema = z.object({ orgId: z.string().uuid() })
const WorkspaceQuerySchema = z.object({
  /** The mode the client wants. Resolved against what the member may actually open. */
  mode: z.string().min(1).max(64).optional(),
  /** Readiness is per platform, as on the navigation endpoint. */
  platform: z.enum(["web", "mobile"]).optional(),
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
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })

  router.use("/:orgId/workspace", requireAuth)

  router.openapi(route, async (c) => {
    const lang = getRequestLocale() === "ar" ? "ar" : "en"
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const { mode, platform } = c.req.valid("query")

    const result = await service.getForUser({
      userId: user.id,
      orgId,
      lang,
      platform,
      requestedModeId: mode,
    })

    // Personalized: a mode list is per member and per permission, so no shared cache may store it.
    c.header("Cache-Control", "private, no-store")

    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap: {
        ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
      },
      errorTrans: trans({ lang: getRequestLocale() }),
      moduleName: "workspace",
    })
  })

  return router
}

export default createGetWorkspaceRoute
