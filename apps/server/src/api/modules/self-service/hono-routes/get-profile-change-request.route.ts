import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { selfServiceErrorsHttpMap as errors } from "../self-service.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ProfileChangeRequestDtoSchema,
  SelfServiceErrorCode as Code,
} from "@avuny/contracts/self-service"
import { RoleErrorCode } from "@avuny/contracts"
import type { SelfServiceCode } from "../self-service.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND:
    errors.HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  SelfServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getProfileChangeRequestRoute = ({
  service,
  requireAuth,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/me/profile-change-requests/{id}",
    operationId: "getMyProfileChangeRequest",
    tags: ["self-service"],
    summary: "Get one of the linked employee's profile change requests",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({
        orgId: z.string().uuid(),
        id: z.string().uuid(),
      }),
    },
    responses: {
      200: jsonOk(
        "Profile change request retrieved",
        ProfileChangeRequestDtoSchema
      ),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
      ]),
      404: jsonError("Not found", [
        Code.HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, id } = c.req.valid("param")
    const result = await service.getMyProfileChangeRequest(user.id, orgId, id)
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

export default getProfileChangeRequestRoute
