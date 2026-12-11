import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { onboardingErrorMap as errors } from "../onboarding.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  UpdateChecklistTemplateItemSchema,
  ChecklistTemplateItemDtoSchema,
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

export const updateChecklistTemplateItemRoute = ({ templates, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/hr/checklists/templates/{templateId}/items/{itemId}",
    operationId: "updateChecklistTemplateItem",
    tags: ["onboarding"],
    summary: "Update a checklist template item",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), templateId: z.string().uuid(), itemId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateChecklistTemplateItemSchema } } },
    },
    responses: {
      200: jsonOk("Checklist template item updated", ChecklistTemplateItemDtoSchema),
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
    const body = c.req.valid("json")
    const result = await templates.updateItem(user.id, orgId, templateId, itemId, body)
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

export default updateChecklistTemplateItemRoute
