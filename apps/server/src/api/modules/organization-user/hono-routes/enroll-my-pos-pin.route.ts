import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import {
  EnrollPosPinSchema,
  OrganizationUserErrorCode as Code,
  PosPinStatusDtoSchema,
} from "@avuny/contracts"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { organizationUserErrorsHttpMap as errors } from "../organization-user.errors.js"
import { honoPath, jsonError, jsonOk } from "./_shared.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ORGANIZATION_USER_NOT_FOUND: errors.ORGANIZATION_USER_NOT_FOUND,
  ORGANIZATION_USER_POS_PIN_NOT_ELIGIBLE:
    errors.ORGANIZATION_USER_POS_PIN_NOT_ELIGIBLE,
  ORGANIZATION_USER_POS_PIN_ALREADY_ENROLLED:
    errors.ORGANIZATION_USER_POS_PIN_ALREADY_ENROLLED,
  ORGANIZATION_USER_POS_PIN_INACTIVE_MEMBER:
    errors.ORGANIZATION_USER_POS_PIN_INACTIVE_MEMBER,
  ORGANIZATION_USER_POS_PIN_PORTAL_NOT_ALLOWED:
    errors.ORGANIZATION_USER_POS_PIN_PORTAL_NOT_ALLOWED,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const enrollMyPosPinRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/members/me/pos-pin/enroll",
    operationId: "enrollMyPosPin",
    tags: ["organization-user"],
    summary: "Enroll own POS PIN credential",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: {
        content: { "application/json": { schema: EnrollPosPinSchema } },
      },
    },
    responses: {
      200: jsonOk("POS PIN enrolled", PosPinStatusDtoSchema),
      403: jsonError("Forbidden", [
        Code.ORGANIZATION_USER_POS_PIN_NOT_ELIGIBLE,
        Code.ORGANIZATION_USER_POS_PIN_INACTIVE_MEMBER,
        Code.ORGANIZATION_USER_POS_PIN_PORTAL_NOT_ALLOWED,
      ]),
      404: jsonError("Member not found", [Code.ORGANIZATION_USER_NOT_FOUND]),
      409: jsonError("Already enrolled", [
        Code.ORGANIZATION_USER_POS_PIN_ALREADY_ENROLLED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")

    const result = await service.enrollMyPosPin(user.id, orgId, body)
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

export default enrollMyPosPinRoute
