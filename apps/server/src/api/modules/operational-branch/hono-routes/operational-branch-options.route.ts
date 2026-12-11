import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  OperationalBranchErrorCode as Code,
  OperationalBranchOptionsQuerySchema,
  OptionListResponseSchema,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

const errorMap = rawErrorMap as Record<Code | RoleErrorCode, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const operationalBranchOptionsRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    // NOTE for B3: this picker carries no member scope in B1. B3 adds the scope filter here and in
    // the service, so a branch-restricted user stops seeing every branch of the organization.
    path: "/organizations/{orgId}/operational-branch-options",
    operationId: "listOperationalBranchOptions",
    tags: ["operational-branch"],
    summary: "Picker options for operational branches (active only, default first)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: OperationalBranchOptionsQuerySchema,
    },
    responses: {
      200: jsonOk("Branch options", OptionListResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const query = c.req.valid("query")

    const result = await service.listOptions(user.id, orgId, query)

    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "operational-branch" })
  })

  return router
}

export default operationalBranchOptionsRoute
