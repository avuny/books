import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { onboardingErrorMap as errors } from "../onboarding.error-map.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ChecklistTemplateItemDtoSchema,
  OnboardingErrorCode as Code
} from "@avuny/contracts/onboarding"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_CHECKLIST_TEMPLATE_NOT_FOUND: errors.HR_CHECKLIST_TEMPLATE_NOT_FOUND,
  HR_CHECKLIST_TEMPLATE_ITEM_NOT_FOUND: errors.HR_CHECKLIST_TEMPLATE_ITEM_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getChecklistTemplateItemRoute = ({ templates, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/checklists/templates/{templateId}/items/{itemId}",
    operationId: "getChecklistTemplateItem",
    tags: ["onboarding"],
    summary: "Get one checklist template item",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), templateId: z.string().uuid(), itemId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Checklist template item retrieved", ChecklistTemplateItemDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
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
    const result = await templates.getItem(user.id, orgId, templateId, itemId)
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

export default getChecklistTemplateItemRoute
