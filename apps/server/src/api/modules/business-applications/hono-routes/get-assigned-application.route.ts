import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter } from "@avuny/hono"
import { createResponseSchema, globalErrorResponses } from "@avuny/utils"
import {
  AssignedBusinessApplicationSchema,
  BUSINESS_APPLICATION_NOT_ASSIGNED,
} from "@avuny/contracts/business-application"
import { RoleErrorCode } from "@avuny/contracts"
import { requireAuth as defaultRequireAuth } from "../../auth/index.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError } from "../../shared/route-helpers.js"
import { assignedApplicationService } from "../assigned-application.service.js"

const router = createOpenAPIRouter()

export const getAssignedApplicationRoute = ({
  requireAuth = defaultRequireAuth,
  requirePermission = defaultRequirePermission,
}: {
  requireAuth?: typeof defaultRequireAuth
  requirePermission?: typeof defaultRequirePermission
} = {}) => {
  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}",
    operationId: "getAssignedBusinessApplication",
    tags: ["business-application"],
    summary:
      "The Business Application this organization is assigned, with its modes and sections",
    middleware: [requireAuth, requirePermission("read:organization")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
    },
    responses: {
      200: {
        description: "The organization's assigned application",
        content: {
          "application/json": {
            schema: createResponseSchema(AssignedBusinessApplicationSchema),
          },
        },
      },
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("This organization has no application assigned", [
        BUSINESS_APPLICATION_NOT_ASSIGNED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const { orgId } = c.req.valid("param")
    const result = await assignedApplicationService.forOrganization(orgId)
    if (!result.ok) {
      return c.json(
        {
          success: false as const,
          error: {
            code: result.code,
            message: "This organization has no Business Application assigned.",
          },
        },
        404
      )
    }
    // The composition belongs to the caller's organization: never let a shared cache store it.
    c.header("Cache-Control", "private, no-store")
    return c.json({ success: true as const, data: result.application }, 200)
  })

  return router
}

export default getAssignedApplicationRoute
