import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { campaignErrorsHttpMap as errors } from "../campaign.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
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
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const removeCampaignRecipientRoute = ({
  service,
  requireAuth,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/crm/campaigns/{campaignId}/recipients/{recipientId}",
    operationId: "removeCampaignRecipient",
    tags: ["campaign"],
    summary: "Remove one recipient from a campaign (recipient row only)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({
        orgId: z.string().uuid(),
        campaignId: z.string().uuid(),
        recipientId: z.string().uuid(),
      }),
    },
    responses: {
      200: jsonOk("Recipient removed", CampaignDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.CRM_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [Code.CRM_CAMPAIGN_NOT_FOUND]),
      409: jsonError("Conflict", [Code.CRM_CAMPAIGN_FROZEN]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, campaignId, recipientId } = c.req.valid("param")
    const result = await service.removeRecipient(
      user.id,
      orgId,
      campaignId,
      recipientId
    )
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "campaign",
    })
  })

  return router
}

export default removeCampaignRecipientRoute
