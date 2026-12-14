import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { campaignErrorsHttpMap as errors } from "../campaign.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  CampaignRecipientOffsetListQuerySchema,
  CampaignRecipientOffsetListResponseSchema,
  CampaignErrorCode as Code,
} from "@avuny/contracts/campaign"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  CRM_CAMPAIGN_NOT_FOUND: errors.CRM_CAMPAIGN_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const listCampaignRecipientsRoute = ({
  service,
  requireAuth,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/crm/campaigns/{campaignId}/recipients",
    operationId: "listCampaignRecipients",
    tags: ["campaign"],
    summary: "List recipients of a campaign",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({
        orgId: z.string().uuid(),
        campaignId: z.string().uuid(),
      }),
      query: CampaignRecipientOffsetListQuerySchema,
    },
    responses: {
      200: jsonOk(
        "Campaign recipients retrieved",
        CampaignRecipientOffsetListResponseSchema
      ),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.CRM_CAMPAIGN_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, campaignId } = c.req.valid("param")
    const query = c.req.valid("query")
    const result = await service.listRecipients(user.id, orgId, campaignId, query)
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

export default listCampaignRecipientsRoute
