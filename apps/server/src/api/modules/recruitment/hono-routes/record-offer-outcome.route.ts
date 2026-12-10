import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { recruitmentErrorsHttpMap as errors } from "../recruitment.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  RecordOfferOutcomeSchema,
  OfferDtoSchema,
  RecruitmentErrorCode as Code
} from "@avuny/contracts/recruitment"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_RECRUITMENT_MODULE_DISABLED: errors.HR_RECRUITMENT_MODULE_DISABLED,
  HR_OFFER_NOT_FOUND: errors.HR_OFFER_NOT_FOUND,
  HR_OFFER_INVALID_STATE: errors.HR_OFFER_INVALID_STATE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const recordOfferOutcomeRoute = ({ offers, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/offers/{offerId}/record-outcome",
    operationId: "recordOfferOutcome",
    tags: ["recruitment"],
    summary: "Record an offer outcome",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), offerId: z.string().uuid() }),
      body: { content: { "application/json": { schema: RecordOfferOutcomeSchema } } },
    },
    responses: {
      200: jsonOk("Offer outcome recorded", OfferDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_RECRUITMENT_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_OFFER_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_OFFER_INVALID_STATE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, offerId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await offers.recordOutcome(user.id, orgId, offerId, body)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "recruitment",
    })
  })

  return router
}

export default recordOfferOutcomeRoute
