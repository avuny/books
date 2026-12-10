import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { onboardingErrorMap as errors } from "../onboarding.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ApproveFinalSettlementSchema,
  FinalSettlementDtoSchema,
  OnboardingErrorCode as Code
} from "@avuny/contracts/onboarding"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_ONBOARDING_MODULE_DISABLED: errors.HR_ONBOARDING_MODULE_DISABLED,
  HR_FINAL_SETTLEMENT_FORBIDDEN: errors.HR_FINAL_SETTLEMENT_FORBIDDEN,
  HR_FINAL_SETTLEMENT_NOT_FOUND: errors.HR_FINAL_SETTLEMENT_NOT_FOUND,
  HR_FINAL_SETTLEMENT_INVALID_STATE: errors.HR_FINAL_SETTLEMENT_INVALID_STATE,
  HR_FINAL_SETTLEMENT_APPROVAL_NOTE_REQUIRED: errors.HR_FINAL_SETTLEMENT_APPROVAL_NOTE_REQUIRED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const approveFinalSettlementRoute = ({ settlements, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/settlements/{settlementId}/approve",
    operationId: "approveFinalSettlement",
    tags: ["onboarding"],
    summary: "Approve a final settlement (REVIEWED to APPROVED)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), settlementId: z.string().uuid() }),
      body: { content: { "application/json": { schema: ApproveFinalSettlementSchema } } },
    },
    responses: {
      200: jsonOk("Final settlement approved", FinalSettlementDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_ONBOARDING_MODULE_DISABLED,
        Code.HR_FINAL_SETTLEMENT_FORBIDDEN,
      ]),
      404: jsonError("Not found", [
        Code.HR_FINAL_SETTLEMENT_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_FINAL_SETTLEMENT_INVALID_STATE,
      ]),
      422: jsonError("Unprocessable entity", [
        Code.HR_FINAL_SETTLEMENT_APPROVAL_NOTE_REQUIRED,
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
    const result = await settlements.approve(user.id, orgId, settlementId, body)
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

export default approveFinalSettlementRoute
