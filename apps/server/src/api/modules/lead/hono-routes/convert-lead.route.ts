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
  CRM_MODULE_DISABLED: errors.CRM_MODULE_DISABLED,
  CRM_LEAD_NOT_FOUND: errors.CRM_LEAD_NOT_FOUND,
  CRM_PARTY_NOT_FOUND: errors.CRM_PARTY_NOT_FOUND,
  CRM_INVALID_TRANSITION: errors.CRM_INVALID_TRANSITION,
  CRM_LEAD_ALREADY_CONVERTED: errors.CRM_LEAD_ALREADY_CONVERTED,
  CRM_CONVERSION_REQUIRES_QUALIFIED: errors.CRM_CONVERSION_REQUIRES_QUALIFIED,
  CRM_PARTY_ROLE_NOT_ACTIVE: errors.CRM_PARTY_ROLE_NOT_ACTIVE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const convertLeadRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/crm/leads/{leadId}/convert",
    operationId: "convertLead",
    tags: ["lead"],
    summary: "Convert a qualified lead into a customer (via Party service)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), leadId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Lead converted", LeadDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.CRM_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [Code.CRM_LEAD_NOT_FOUND, Code.CRM_PARTY_NOT_FOUND]),
      409: jsonError("Conflict", [
        Code.CRM_INVALID_TRANSITION,
        Code.CRM_LEAD_ALREADY_CONVERTED,
        Code.CRM_CONVERSION_REQUIRES_QUALIFIED,
      ]),
      422: jsonError("Unprocessable entity", [Code.CRM_PARTY_ROLE_NOT_ACTIVE]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, leadId } = c.req.valid("param")
    const result = await service.convert(user.id, orgId, leadId)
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

export default convertLeadRoute
