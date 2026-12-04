import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { leaveErrorsHttpMap as errors } from "../leave.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  LeaveErrorCode as Code,
  DeleteLeavePolicyResponseSchema,
} from "@avuny/contracts/leave"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_LEAVE_POLICY_MODULE_DISABLED: errors.HR_LEAVE_POLICY_MODULE_DISABLED,
  HR_LEAVE_POLICY_NOT_FOUND: errors.HR_LEAVE_POLICY_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteLeavePolicyRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/leave-policies/{policyId}",
    operationId: "deleteLeavePolicy",
    tags: ["leave"],
    summary: "Delete a leave policy",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), policyId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Leave policy deleted", DeleteLeavePolicyResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_LEAVE_POLICY_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_LEAVE_POLICY_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, policyId } = c.req.valid("param")
    const result = await service.deleteLeavePolicy(user.id, orgId, policyId)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "leave",
    })
  })

  return router
}

export default deleteLeavePolicyRoute
