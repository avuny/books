import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { campaignErrorsHttpMap as errors } from "../campaign.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  AddRecipientSchema,
  CampaignDtoSchema,
  CampaignErrorCode as Code,
} from "@avuny/contracts/campaign"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  CRM_MODULE_DISABLED: errors.CRM_MODULE_DISABLED,
  CRM_CAMPAIGN_NOT_FOUND: errors.CRM_CAMPAIGN_NOT_FOUND,
  CRM_CAMPAIGN_FROZEN: errors.CRM_CAMPAIGN_FROZEN,
  CRM_CAMPAIGN_RECIPIENT_DUPLICATE: errors.CRM_CAMPAIGN_RECIPIENT_DUPLICATE,
  CRM_CAMPAIGN_RECIPIENT_REQUIRED: errors.CRM_CAMPAIGN_RECIPIENT_REQUIRED,
  CRM_CAMPAIGN_RECIPIENT_INVALID: errors.CRM_CAMPAIGN_RECIPIENT_INVALID,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const addCampaignRecipientRoute = ({
  service,
  requireAuth,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/crm/campaigns/{campaignId}/recipients",
    operationId: "addCampaignRecipient",
    tags: ["campaign"],
    summary: "Enrol one addressee (a lead or a converted customer) in a campaign",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({
        orgId: z.string().uuid(),
        campaignId: z.string().uuid(),
      }),
      body: { content: { "application/json": { schema: AddRecipientSchema } } },
    },
    responses: {
      201: jsonOk("Recipient added", CampaignDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.CRM_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [Code.CRM_CAMPAIGN_NOT_FOUND]),
      409: jsonError("Conflict", [
        Code.CRM_CAMPAIGN_FROZEN,
        Code.CRM_CAMPAIGN_RECIPIENT_DUPLICATE,
      ]),
      422: jsonError("Unprocessable entity", [
        Code.CRM_CAMPAIGN_RECIPIENT_REQUIRED,
        Code.CRM_CAMPAIGN_RECIPIENT_INVALID,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, campaignId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.addRecipient(user.id, orgId, campaignId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "campaign",
    })
  })

  return router
}

export default addCampaignRecipientRoute
