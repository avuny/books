import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { onboardingErrorMap as errors } from "../onboarding.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ChecklistInstanceItemDtoSchema,
  OnboardingErrorCode as Code
} from "@avuny/contracts/onboarding"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_CHECKLIST_INSTANCE_NOT_FOUND: errors.HR_CHECKLIST_INSTANCE_NOT_FOUND,
  HR_CHECKLIST_INSTANCE_ITEM_NOT_FOUND: errors.HR_CHECKLIST_INSTANCE_ITEM_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getChecklistInstanceItemRoute = ({ instances, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/checklists/{instanceId}/items/{itemId}",
    operationId: "getChecklistInstanceItem",
    tags: ["onboarding"],
    summary: "Get one checklist instance item",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), instanceId: z.string().uuid(), itemId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Checklist instance item retrieved", ChecklistInstanceItemDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
      ]),
      404: jsonError("Not found", [
        Code.HR_CHECKLIST_INSTANCE_NOT_FOUND,
        Code.HR_CHECKLIST_INSTANCE_ITEM_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, instanceId, itemId } = c.req.valid("param")
    const result = await instances.getItem(user.id, orgId, instanceId, itemId)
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

export default getChecklistInstanceItemRoute
