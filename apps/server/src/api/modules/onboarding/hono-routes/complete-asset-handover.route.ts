import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { onboardingErrorMap as errors } from "../onboarding.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  CompleteAssetHandoverSchema,
  AssetHandoverDtoSchema,
  OnboardingErrorCode as Code
} from "@avuny/contracts/onboarding"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_ONBOARDING_MODULE_DISABLED: errors.HR_ONBOARDING_MODULE_DISABLED,
  HR_CHECKLIST_INSTANCE_NOT_FOUND: errors.HR_CHECKLIST_INSTANCE_NOT_FOUND,
  HR_ASSET_HANDOVER_NOT_FOUND: errors.HR_ASSET_HANDOVER_NOT_FOUND,
  HR_ASSET_HANDOVER_INVALID_STATE: errors.HR_ASSET_HANDOVER_INVALID_STATE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const completeAssetHandoverRoute = ({ instances, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/checklists/{instanceId}/handovers/{handoverId}/complete",
    operationId: "completeAssetHandover",
    tags: ["onboarding"],
    summary: "Complete an asset handover",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), instanceId: z.string().uuid(), handoverId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CompleteAssetHandoverSchema } } },
    },
    responses: {
      200: jsonOk("Asset handover completed", AssetHandoverDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_ONBOARDING_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_CHECKLIST_INSTANCE_NOT_FOUND,
        Code.HR_ASSET_HANDOVER_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_ASSET_HANDOVER_INVALID_STATE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, instanceId, handoverId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await instances.completeHandover(user.id, orgId, instanceId, handoverId, body)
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

export default completeAssetHandoverRoute
