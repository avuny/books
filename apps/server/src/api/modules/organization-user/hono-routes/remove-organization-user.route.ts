import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import {
  OrganizationUserDtoSchema,
  OrganizationUserErrorCode as Code,
} from "@avuny/contracts"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { organizationUserErrorsHttpMap as errors } from "../organization-user.errors.js"
import { honoPath, jsonError, jsonOk } from "./_shared.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ORGANIZATION_USER_NOT_FOUND: errors.ORGANIZATION_USER_NOT_FOUND,
  ORGANIZATION_USER_FORBIDDEN: errors.ORGANIZATION_USER_FORBIDDEN,
  ORGANIZATION_USER_OWNER_PROTECTED: errors.ORGANIZATION_USER_OWNER_PROTECTED,
  ORGANIZATION_USER_SELF_ACTION_NOT_ALLOWED:
    errors.ORGANIZATION_USER_SELF_ACTION_NOT_ALLOWED,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const removeOrganizationUserRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/members/{memberId}",
    operationId: "removeOrganizationUser",
    tags: ["organization-user"],
    summary: "Remove a member from the organization",
    description:
      "Ends a membership without deleting anything: access and role assignments stop now, " +
      "while documents, audit rows and the membership itself stay as history.",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), memberId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Member removed", OrganizationUserDtoSchema),
      403: jsonError("Forbidden", [Code.ORGANIZATION_USER_FORBIDDEN]),
      404: jsonError("Member not found", [Code.ORGANIZATION_USER_NOT_FOUND]),
      409: jsonError("Conflict", [
        Code.ORGANIZATION_USER_OWNER_PROTECTED,
        Code.ORGANIZATION_USER_SELF_ACTION_NOT_ALLOWED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, memberId } = c.req.valid("param")

    const result = await service.removeMember(user.id, orgId, memberId)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "organization-user",
    })
  })

  return router
}

export default removeOrganizationUserRoute
