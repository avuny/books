import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { fail, globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { campaignErrorsHttpMap as errors } from "../campaign.errors.js"
import { patchHasStatus } from "../campaign.rules.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  UpdateCampaignSchema,
  CampaignDtoSchema,
  CampaignErrorCode as Code,
} from "@avuny/contracts/campaign"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  CRM_MODULE_DISABLED: errors.CRM_MODULE_DISABLED,
  CRM_CAMPAIGN_NOT_FOUND: errors.CRM_CAMPAIGN_NOT_FOUND,
  CRM_INVALID_TRANSITION: errors.CRM_INVALID_TRANSITION,
  CRM_CAMPAIGN_COST_INVALID: errors.CRM_CAMPAIGN_COST_INVALID,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateCampaignRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/crm/campaigns/{campaignId}",
    operationId: "updateCampaign",
    tags: ["campaign"],
    summary: "Update a campaign (CAM-R5: status cannot be written here)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({
        orgId: z.string().uuid(),
        campaignId: z.string().uuid(),
      }),
      body: { content: { "application/json": { schema: UpdateCampaignSchema } } },
    },
    responses: {
      200: jsonOk("Campaign updated", CampaignDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.CRM_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [Code.CRM_CAMPAIGN_NOT_FOUND]),
      409: jsonError("Conflict", [Code.CRM_INVALID_TRANSITION]),
      422: jsonError("Unprocessable entity", [Code.CRM_CAMPAIGN_COST_INVALID]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  // CAM-R5 pre-validation guard (lead LEAD-R7 precedent): the schema's
  // "send at least one field" refine only sees the body AFTER Zod strips
  // the unknown `status` key — so a status-only patch dies with 422 and
  // never reaches the service's CRM_INVALID_TRANSITION check. This
  // middleware peeks at a clone of the raw JSON body and answers 409 in
  // the standard domain-error envelope when the patch carries a `status`
  // key. The service stays the authoritative CAM-R5 check for direct
  // callers.
  router.use(honoPath(route.path), async (c, next) => {
    if (c.req.method !== "PATCH") {
      await next()
      return
    }
    let raw: unknown
    try {
      raw = await c.req.raw.clone().json()
    } catch {
      // No (or malformed) JSON body: leave it to the schema validator.
      await next()
      return
    }
    if (!patchHasStatus(raw)) {
      await next()
      return
    }
    const errorTrans = trans({ lang: getRequestLocale() })
    return handleResult({
      c,
      result: fail({
        error: Code.CRM_INVALID_TRANSITION,
        msg: "Campaign status can only change through activate, complete or cancel",
      }),
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "campaign",
    })
  })

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, campaignId } = c.req.valid("param")
    const body = c.req.valid("json")

    // CAM-R5: the schema is not .strict(), so the raw body goes to the
    // service alongside the validated body.
    const rawBody: unknown = await c.req.json()
    const result = await service.update(user.id, orgId, campaignId, body, rawBody)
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

export default updateCampaignRoute
