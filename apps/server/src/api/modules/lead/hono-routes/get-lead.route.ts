import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { leadErrorsHttpMap as errors } from "../lead.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import { LeadDtoSchema, LeadErrorCode as Code } from "@avuny/contracts/lead"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  CRM_LEAD_NOT_FOUND: errors.CRM_LEAD_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getLeadRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/crm/leads/{leadId}",
    operationId: "getLead",
    tags: ["lead"],
    summary: "Get one lead",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), leadId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Lead retrieved", LeadDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.CRM_LEAD_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, leadId } = c.req.valid("param")
    const result = await service.get(user.id, orgId, leadId)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "lead",
    })
  })

  return router
}

export default getLeadRoute
