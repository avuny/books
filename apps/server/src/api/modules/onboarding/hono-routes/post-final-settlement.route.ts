import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { onboardingErrorMap as errors } from "../onboarding.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  FinalSettlementDtoSchema,
  OnboardingErrorCode as Code
} from "@avuny/contracts/onboarding"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_ONBOARDING_MODULE_DISABLED: errors.HR_ONBOARDING_MODULE_DISABLED,
  HR_FINAL_SETTLEMENT_NOT_FOUND: errors.HR_FINAL_SETTLEMENT_NOT_FOUND,
  HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE: errors.HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const postFinalSettlementRoute = ({ settlements, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/settlements/{settlementId}/post",
    operationId: "postFinalSettlement",
    tags: ["onboarding"],
    summary: "Post a final settlement (refused until accounting lands the final_settlement event)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), settlementId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Final settlement posted", FinalSettlementDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_ONBOARDING_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_FINAL_SETTLEMENT_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, settlementId } = c.req.valid("param")
    const result = await settlements.post(user.id, orgId, settlementId, {})
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "onboarding",
    })
  })

  return router
}

export default postFinalSettlementRoute
