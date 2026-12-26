import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { OperationalBranchDtoSchema, OperationalBranchErrorCode as Code, RoleErrorCode } from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { operationalBranchErrorsHttpMap as errors } from "../operational-branch.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  OPERATIONAL_BRANCH_NOT_FOUND: errors.OPERATIONAL_BRANCH_NOT_FOUND,
  OPERATIONAL_BRANCH_ALREADY_INACTIVE: errors.OPERATIONAL_BRANCH_ALREADY_INACTIVE,
  OPERATIONAL_BRANCH_DEFAULT_PROTECTED: errors.OPERATIONAL_BRANCH_DEFAULT_PROTECTED,
  OPERATIONAL_BRANCH_DEPENDENCY_ACTIVE: errors.OPERATIONAL_BRANCH_DEPENDENCY_ACTIVE,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

const errorMap = rawErrorMap as Record<Code | RoleErrorCode, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const deactivateOperationalBranchRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/operational-branches/{branchId}/deactivate",
    operationId: "deactivateOperationalBranch",
    tags: ["operational-branch"],
    summary: "Deactivate an operational branch",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), branchId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Branch deactivated", OperationalBranchDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.OPERATIONAL_BRANCH_NOT_FOUND]),
      409: jsonError("Conflict", [
        Code.OPERATIONAL_BRANCH_ALREADY_INACTIVE,
        Code.OPERATIONAL_BRANCH_DEFAULT_PROTECTED,
        Code.OPERATIONAL_BRANCH_DEPENDENCY_ACTIVE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, branchId } = c.req.valid("param")

    const result = await service.deactivate(user.id, orgId, branchId)

    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "operational-branch" })
  })

  return router
}

export default deactivateOperationalBranchRoute
