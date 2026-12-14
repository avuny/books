import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { orgStructureErrorsHttpMap as errors } from "../org-structure.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  DeleteBranchResponseSchema,
  OrgStructureErrorCode as Code,
} from "@avuny/contracts/org-structure"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_BRANCH_MODULE_DISABLED: errors.HR_BRANCH_MODULE_DISABLED,
  HR_BRANCH_NOT_FOUND: errors.HR_BRANCH_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteBranchRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/branches/{branchId}",
    operationId: "deleteBranch",
    tags: ["org-structure"],
    summary: "Soft-delete a branch (D-ORG-7: employee references do not block it)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), branchId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Branch deleted", DeleteBranchResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_BRANCH_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_BRANCH_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, branchId } = c.req.valid("param")
    const result = await service.deleteBranch(user.id, orgId, branchId)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "org-structure",
    })
  })

  return router
}

export default deleteBranchRoute
