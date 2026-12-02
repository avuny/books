import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { leadErrorsHttpMap as errors } from "../lead.errors.js"
import { campaignErrorsHttpMap as campaignErrors } from "../../campaign/index.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  CreateLeadSchema,
  LeadDtoSchema,
  LeadErrorCode,
} from "@avuny/contracts/lead"
import { CampaignErrorCode } from "@avuny/contracts/campaign"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

type Code = LeadErrorCode | CampaignErrorCode

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  CRM_MODULE_DISABLED: errors.CRM_MODULE_DISABLED,
  CRM_CAMPAIGN_NOT_ATTRIBUTABLE:
    campaignErrors.CRM_CAMPAIGN_NOT_ATTRIBUTABLE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createLeadRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/crm/leads",
    operationId: "createLead",
    tags: ["lead"],
    summary: "Create a lead in the organization",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateLeadSchema } } },
    },
    responses: {
      201: jsonOk("Lead created", LeadDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        LeadErrorCode.CRM_MODULE_DISABLED,
      ]),
      409: jsonError("Conflict", [
        CampaignErrorCode.CRM_CAMPAIGN_NOT_ATTRIBUTABLE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.create(user.id, orgId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "lead",
    })
  })

  return router
}

export default createLeadRoute
