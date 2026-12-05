import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { selfServiceErrorsHttpMap as errors } from "../self-service.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  DecideProfileChangeRequestResponseSchema,
  DecideProfileChangeRequestSchema,
  SelfServiceErrorCode as Code,
} from "@avuny/contracts/self-service"
import { RoleErrorCode } from "@avuny/contracts"
import type { SelfServiceCode } from "../self-service.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_SELF_MODULE_DISABLED: errors.HR_SELF_MODULE_DISABLED,
  HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND:
    errors.HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND,
  HR_SELF_PROFILE_CHANGE_REQUEST_INVALID_STATE:
    errors.HR_SELF_PROFILE_CHANGE_REQUEST_INVALID_STATE,
  HR_SELF_PROFILE_CHANGE_REQUEST_ALREADY_DECIDED:
    errors.HR_SELF_PROFILE_CHANGE_REQUEST_ALREADY_DECIDED,
  HR_SELF_SELF_DECISION: errors.HR_SELF_SELF_DECISION,
} as const

const errorMap = rawErrorMap as Record<
  SelfServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const decideProfileChangeRequestRoute = ({
  service,
  requireAuth,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/me/profile-change-requests/{id}/decide",
    operationId: "decideProfileChangeRequest",
    tags: ["self-service"],
    summary: "Approve or reject a profile change request (HR approver only)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({
        orgId: z.string().uuid(),
        id: z.string().uuid(),
      }),
      body: {
        content: {
          "application/json": { schema: DecideProfileChangeRequestSchema },
        },
      },
    },
    responses: {
      200: jsonOk(
        "Profile change request decided",
        DecideProfileChangeRequestResponseSchema
      ),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_SELF_MODULE_DISABLED,
        Code.HR_SELF_SELF_DECISION,
      ]),
      404: jsonError("Not found", [
        Code.HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_SELF_PROFILE_CHANGE_REQUEST_INVALID_STATE,
        Code.HR_SELF_PROFILE_CHANGE_REQUEST_ALREADY_DECIDED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, id } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.decideProfileChangeRequest(
      user.id,
      orgId,
      id,
      body
    )
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "self-service",
    })
  })

  return router
}

export default decideProfileChangeRequestRoute
