import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { onboardingErrorMap as errors } from "../onboarding.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  FinalSettlementLineDtoSchema,
  OnboardingErrorCode as Code
} from "@avuny/contracts/onboarding"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_FINAL_SETTLEMENT_NOT_FOUND: errors.HR_FINAL_SETTLEMENT_NOT_FOUND,
  HR_FINAL_SETTLEMENT_LINE_NOT_FOUND: errors.HR_FINAL_SETTLEMENT_LINE_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getFinalSettlementLineRoute = ({ settlements, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/settlements/{settlementId}/lines/{lineId}",
    operationId: "getFinalSettlementLine",
    tags: ["onboarding"],
    summary: "Get one final settlement line",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), settlementId: z.string().uuid(), lineId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Final settlement line retrieved", FinalSettlementLineDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
      ]),
      404: jsonError("Not found", [
        Code.HR_FINAL_SETTLEMENT_NOT_FOUND,
        Code.HR_FINAL_SETTLEMENT_LINE_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, settlementId, lineId } = c.req.valid("param")
    const result = await settlements.getLine(user.id, orgId, settlementId, lineId)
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

export default getFinalSettlementLineRoute
