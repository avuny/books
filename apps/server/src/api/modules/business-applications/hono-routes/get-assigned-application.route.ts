import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { createResponseSchema, fail, globalErrorResponses, ok } from "@avuny/utils"
import {
  AssignedBusinessApplicationSchema,
  BUSINESS_APPLICATION_NOT_ASSIGNED,
} from "@avuny/contracts/business-application"
import { RoleErrorCode } from "@avuny/contracts"
import { requireAuth as defaultRequireAuth } from "../../auth/index.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { trans } from "../../../intl/i18next.js"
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
    // The composition belongs to the caller's organization: never let a shared cache store it.
    c.header("Cache-Control", "private, no-store")
    return handleResult({
      c,
      result: result.ok
        ? ok({ data: result.application })
        : fail({
            error: BUSINESS_APPLICATION_NOT_ASSIGNED,
            msg: "This organization has no Business Application assigned",
          }),
      successStatus: 200,
      errorMap: {
        [BUSINESS_APPLICATION_NOT_ASSIGNED]: {
          statusCode: 404,
          responseMessage: "This organization has no Business Application assigned",
        },
      },
      errorTrans: trans({ lang: getRequestLocale() }),
      moduleName: "business-application",
    })
  })

  return router
}

export default getAssignedApplicationRoute
