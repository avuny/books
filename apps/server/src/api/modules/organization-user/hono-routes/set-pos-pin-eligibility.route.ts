import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import {
  OrganizationUserErrorCode as Code,
  PosPinStatusDtoSchema,
  SetPosPinEligibilitySchema,
} from "@avuny/contracts"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { organizationUserErrorsHttpMap as errors } from "../organization-user.errors.js"
import { honoPath, jsonError, jsonOk } from "./_shared.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ORGANIZATION_USER_FORBIDDEN: errors.ORGANIZATION_USER_FORBIDDEN,
  ORGANIZATION_USER_NOT_FOUND: errors.ORGANIZATION_USER_NOT_FOUND,
  ORGANIZATION_USER_POS_PIN_PORTAL_NOT_ALLOWED:
    errors.ORGANIZATION_USER_POS_PIN_PORTAL_NOT_ALLOWED,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const setPosPinEligibilityRoute = ({
  service,
  requireAuth,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "put",
    path: "/organizations/{orgId}/members/{memberId}/pos-pin/eligibility",
    operationId: "setPosPinEligibility",
    tags: ["organization-user"],
    summary: "Set a member's POS PIN enrollment eligibility",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), memberId: z.string().uuid() }),
      body: {
        content: { "application/json": { schema: SetPosPinEligibilitySchema } },
      },
    },
    responses: {
      200: jsonOk("POS PIN eligibility updated", PosPinStatusDtoSchema),
      403: jsonError("Forbidden", [
        Code.ORGANIZATION_USER_FORBIDDEN,
        Code.ORGANIZATION_USER_POS_PIN_PORTAL_NOT_ALLOWED,
      ]),
      404: jsonError("Member not found", [Code.ORGANIZATION_USER_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, memberId } = c.req.valid("param")
    const body = c.req.valid("json")

    const result = await service.setPosPinEligibility(
      user.id,
      orgId,
      memberId,
      body
    )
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

export default setPosPinEligibilityRoute
