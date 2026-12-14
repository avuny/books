import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { selfServiceErrorsHttpMap as errors } from "../self-service.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  CreateProfileChangeRequestSchema,
  ProfileChangeRequestDtoSchema,
  SelfServiceErrorCode as Code,
} from "@avuny/contracts/self-service"
import { RoleErrorCode } from "@avuny/contracts"
import type { SelfServiceCode } from "../self-service.types.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_SELF_MODULE_DISABLED: errors.HR_SELF_MODULE_DISABLED,
  HR_SELF_EMPLOYEE_NOT_LINKED: errors.HR_SELF_EMPLOYEE_NOT_LINKED,
} as const

const errorMap = rawErrorMap as Record<
  SelfServiceCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createProfileChangeRequestRoute = ({
  service,
  requireAuth,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/me/profile-change-requests",
    operationId: "createProfileChangeRequest",
    tags: ["self-service"],
    summary: "Request a correction to the linked employee's profile",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: {
        content: {
          "application/json": { schema: CreateProfileChangeRequestSchema },
        },
      },
    },
    responses: {
      201: jsonOk(
        "Profile change request created",
        ProfileChangeRequestDtoSchema
      ),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_SELF_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [Code.HR_SELF_EMPLOYEE_NOT_LINKED]),
      // No 422 domain code: a bad field/value is refused by the
      // contracts zod schema as 422 VALIDATION_ERROR (global responses).
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.createProfileChangeRequest(user.id, orgId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "self-service",
    })
  })

  return router
}

export default createProfileChangeRequestRoute
