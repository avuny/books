import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import {
  OrganizationUserErrorCode as Code,
  PosPinStatusDtoSchema,
} from "@avuny/contracts"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { organizationUserErrorsHttpMap as errors } from "../organization-user.errors.js"
import { honoPath, jsonError, jsonOk } from "./_shared.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ORGANIZATION_USER_FORBIDDEN: errors.ORGANIZATION_USER_FORBIDDEN,
  ORGANIZATION_USER_NOT_FOUND: errors.ORGANIZATION_USER_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const getMemberPosPinStatusRoute = ({
  service,
  requireAuth,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/members/{memberId}/pos-pin",
    operationId: "getMemberPosPinStatus",
    tags: ["organization-user"],
    summary: "Get a member's POS PIN credential status",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), memberId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("POS PIN status retrieved", PosPinStatusDtoSchema),
      403: jsonError("Forbidden", [Code.ORGANIZATION_USER_FORBIDDEN]),
      404: jsonError("Member not found", [Code.ORGANIZATION_USER_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, memberId } = c.req.valid("param")

    const result = await service.getMemberPosPinStatus(user.id, orgId, memberId)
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

export default getMemberPosPinStatusRoute
