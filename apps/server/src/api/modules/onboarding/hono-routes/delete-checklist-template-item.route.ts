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
  HR_CHECKLIST_TEMPLATE_NOT_FOUND: errors.HR_CHECKLIST_TEMPLATE_NOT_FOUND,
  HR_CHECKLIST_TEMPLATE_ITEM_NOT_FOUND: errors.HR_CHECKLIST_TEMPLATE_ITEM_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteChecklistTemplateItemRoute = ({ templates, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/checklists/templates/{templateId}/items/{itemId}",
    operationId: "deleteChecklistTemplateItem",
    tags: ["onboarding"],
    summary: "Delete a checklist template item",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), templateId: z.string().uuid(), itemId: z.string().uuid() }),
    },
    responses: {
      204: { description: "Checklist template item deleted" },
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_ONBOARDING_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_CHECKLIST_TEMPLATE_NOT_FOUND,
        Code.HR_CHECKLIST_TEMPLATE_ITEM_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, templateId, itemId } = c.req.valid("param")
    const result = await templates.removeItem(user.id, orgId, templateId, itemId)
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

export default deleteChecklistTemplateItemRoute
