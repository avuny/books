import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { OperationalBranchBlockersDtoSchema, OperationalBranchErrorCode as Code, RoleErrorCode } from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { operationalBranchErrorsHttpMap as errors } from "../operational-branch.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  OPERATIONAL_BRANCH_NOT_FOUND: errors.OPERATIONAL_BRANCH_NOT_FOUND,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

const errorMap = rawErrorMap as Record<Code | RoleErrorCode, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

/**
 * The deactivation read. It runs the same registered checks as the deactivate route, so the browser
 * never computes blockers itself, and it reports `registeredKinds` so an empty blocker list is not
 * read as "no dependencies". There is no all-branches variant: B6 calls this per row on demand.
 */
export const operationalBranchBlockersRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/operational-branches/{branchId}/blockers",
    operationId: "getOperationalBranchBlockers",
    tags: ["operational-branch"],
    summary: "Deactivation blockers of one operational branch",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), branchId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Branch blockers", OperationalBranchBlockersDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.OPERATIONAL_BRANCH_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, branchId } = c.req.valid("param")

    const result = await service.blockers(user.id, orgId, branchId)

    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "operational-branch" })
  })

  return router
}

export default operationalBranchBlockersRoute
