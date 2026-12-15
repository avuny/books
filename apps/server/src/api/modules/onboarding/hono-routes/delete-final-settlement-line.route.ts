import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { onboardingErrorMap as errors } from "../onboarding.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, honoPath } from "./_shared.js"
import {
  OnboardingErrorCode as Code
} from "@avuny/contracts/onboarding"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_ONBOARDING_MODULE_DISABLED: errors.HR_ONBOARDING_MODULE_DISABLED,
  HR_FINAL_SETTLEMENT_NOT_FOUND: errors.HR_FINAL_SETTLEMENT_NOT_FOUND,
  HR_FINAL_SETTLEMENT_LINE_NOT_FOUND: errors.HR_FINAL_SETTLEMENT_LINE_NOT_FOUND,
  HR_FINAL_SETTLEMENT_LINE_INVALID_STATE: errors.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteFinalSettlementLineRoute = ({ settlements, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/settlements/{settlementId}/lines/{lineId}",
    operationId: "deleteFinalSettlementLine",
    tags: ["onboarding"],
    summary: "Delete a final settlement line",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), settlementId: z.string().uuid(), lineId: z.string().uuid() }),
    },
    responses: {
      204: { description: "Final settlement line deleted" },
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_ONBOARDING_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_FINAL_SETTLEMENT_NOT_FOUND,
        Code.HR_FINAL_SETTLEMENT_LINE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, settlementId, lineId } = c.req.valid("param")
    const result = await settlements.removeLine(user.id, orgId, settlementId, lineId)
    if (!result.success) {
      return handleResult({
        c,
        result,
        successStatus: 200,
        errorMap,
        errorTrans,
        moduleName: "onboarding",
      })
    }
    // 204 carries no body: handleResult always emits
    // { success, data }, and a Response with status 204 cannot
    // have a body (sign-out precedent: c.body(null, 204)).
    return c.body(null, 204)
  })

  return router
}

export default deleteFinalSettlementLineRoute
