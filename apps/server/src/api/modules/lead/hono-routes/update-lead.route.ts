import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { fail, globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { leadErrorsHttpMap as errors } from "../lead.errors.js"
import { patchHasCampaignId, patchHasStatus } from "../lead.rules.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  UpdateLeadSchema,
  LeadDtoSchema,
  LeadErrorCode as Code,
} from "@avuny/contracts/lead"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  CRM_MODULE_DISABLED: errors.CRM_MODULE_DISABLED,
  CRM_LEAD_NOT_FOUND: errors.CRM_LEAD_NOT_FOUND,
  CRM_INVALID_TRANSITION: errors.CRM_INVALID_TRANSITION,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateLeadRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/crm/leads/{leadId}",
    operationId: "updateLead",
    tags: ["lead"],
    summary: "Update a lead (LEAD-R7: status cannot be written here)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), leadId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateLeadSchema } } },
    },
    responses: {
      200: jsonOk("Lead updated", LeadDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.CRM_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [Code.CRM_LEAD_NOT_FOUND]),
      409: jsonError("Conflict", [Code.CRM_INVALID_TRANSITION]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  // LEAD-R7 pre-validation guard: @hono/zod-openapi validates the body
  // against UpdateLeadSchema before the handler runs, and the schema's
  // "send at least one field" refine only sees the body AFTER Zod strips
  // the unknown `status` key — so a status-only patch dies with 422 and
  // never reaches the service's CRM_INVALID_TRANSITION check. This
  // middleware (after requireAuth, before the OpenAPI route) peeks at a
  // clone of the raw JSON body — the original body stays untouched for
  // validation — and answers 409 in the standard domain-error envelope
  // when the patch carries a `status` key. The service stays the
  // authoritative LEAD-R7 check for direct callers; this only lets HTTP
  // requests reach the same outcome instead of the 422 shadow.
  // (Adding `status` to UpdateLeadSchema was NOT the fix: the contracts
  // test asserts the key is stripped from the parsed output, and the
  // schema deliberately carries no status field.)
  //
  // CAM-R2: the same shadow applies to `campaign_id` — a campaign_id-only
  // patch would 422 before the service's CRM_INVALID_TRANSITION check, so
  // the guard rejects it here too.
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
    const hasStatus = patchHasStatus(raw)
    const hasCampaignId = patchHasCampaignId(raw)
    if (!hasStatus && !hasCampaignId) {
      await next()
      return
    }
    const errorTrans = trans({ lang: getRequestLocale() })
    return handleResult({
      c,
      result: fail({
        error: Code.CRM_INVALID_TRANSITION,
        msg: hasCampaignId
          ? "A lead's campaign cannot be changed after creation"
          : "Lead status can only change through qualify, disqualify, convert or reopen",
      }),
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "lead",
    })
  })

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, leadId } = c.req.valid("param")
    const body = c.req.valid("json")

    // LEAD-R7: the schema is not .strict() (it must not strip `status`
    // silently), so the raw body goes to the service alongside the
    // validated body; a `status` key there is rejected with 409. The
    // pre-validation guard above is what lets a status-only patch reach
    // this point at all — without it the schema refine 422s first.
    const rawBody: unknown = await c.req.json()
    const result = await service.update(user.id, orgId, leadId, body, rawBody)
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

export default updateLeadRoute
