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
  OPERATIONAL_BRANCH_DEFAULT_NOT_ELIGIBLE: errors.OPERATIONAL_BRANCH_DEFAULT_NOT_ELIGIBLE,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

const errorMap = rawErrorMap as Record<Code | RoleErrorCode, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const setDefaultOperationalBranchRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/operational-branches/{branchId}/set-default",
    operationId: "setDefaultOperationalBranch",
    tags: ["operational-branch"],
    summary: "Make an operational branch the organization default",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), branchId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Default branch changed", OperationalBranchDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.OPERATIONAL_BRANCH_NOT_FOUND]),
      422: jsonError("Unprocessable", [Code.OPERATIONAL_BRANCH_DEFAULT_NOT_ELIGIBLE]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, branchId } = c.req.valid("param")

    const result = await service.setDefault(user.id, orgId, branchId)

    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "operational-branch" })
  })

  return router
}

export default setDefaultOperationalBranchRoute
