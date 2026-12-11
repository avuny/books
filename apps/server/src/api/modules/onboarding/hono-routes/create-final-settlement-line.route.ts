import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { onboardingErrorMap as errors } from "../onboarding.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  CreateFinalSettlementLineSchema,
  FinalSettlementLineDtoSchema,
  OnboardingErrorCode as Code
} from "@avuny/contracts/onboarding"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_ONBOARDING_MODULE_DISABLED: errors.HR_ONBOARDING_MODULE_DISABLED,
  HR_FINAL_SETTLEMENT_NOT_FOUND: errors.HR_FINAL_SETTLEMENT_NOT_FOUND,
  HR_FINAL_SETTLEMENT_LINE_SOURCE_NOT_FOUND: errors.HR_FINAL_SETTLEMENT_LINE_SOURCE_NOT_FOUND,
  HR_FINAL_SETTLEMENT_LINE_INVALID_STATE: errors.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE,
  HR_FINAL_SETTLEMENT_RECOVERY_EXCEEDS_BALANCE: errors.HR_FINAL_SETTLEMENT_RECOVERY_EXCEEDS_BALANCE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createFinalSettlementLineRoute = ({ settlements, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/settlements/{settlementId}/lines",
    operationId: "createFinalSettlementLine",
    tags: ["onboarding"],
    summary: "Create a final settlement line",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), settlementId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateFinalSettlementLineSchema } } },
    },
    responses: {
      201: jsonOk("Final settlement line created", FinalSettlementLineDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_ONBOARDING_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_FINAL_SETTLEMENT_NOT_FOUND,
        Code.HR_FINAL_SETTLEMENT_LINE_SOURCE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE,
        Code.HR_FINAL_SETTLEMENT_RECOVERY_EXCEEDS_BALANCE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, settlementId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await settlements.createLine(user.id, orgId, settlementId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "onboarding",
    })
  })

  return router
}

export default createFinalSettlementLineRoute
