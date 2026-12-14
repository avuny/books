import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { fail, globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { opportunityErrorsHttpMap as errors } from "../opportunity.errors.js"
import { patchHasForbiddenField } from "../opportunity.rules.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  UpdateOpportunitySchema,
  OpportunityDtoSchema,
  OpportunityErrorCode as Code,
} from "@avuny/contracts/opportunity"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  CRM_MODULE_DISABLED: errors.CRM_MODULE_DISABLED,
  CRM_OPPORTUNITY_NOT_FOUND: errors.CRM_OPPORTUNITY_NOT_FOUND,
  CRM_INVALID_TRANSITION: errors.CRM_INVALID_TRANSITION,
  CRM_AMOUNT_INVALID: errors.CRM_AMOUNT_INVALID,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateOpportunityRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/crm/opportunities/{opportunityId}",
    operationId: "updateOpportunity",
    tags: ["opportunity"],
    summary: "Update a deal (DEAL-R6: stage cannot be written here; DEAL-R2: lead_id is immutable)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({
        orgId: z.string().uuid(),
        opportunityId: z.string().uuid(),
      }),
      body: { content: { "application/json": { schema: UpdateOpportunitySchema } } },
    },
    responses: {
      200: jsonOk("Deal updated", OpportunityDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.CRM_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [Code.CRM_OPPORTUNITY_NOT_FOUND]),
      409: jsonError("Conflict", [Code.CRM_INVALID_TRANSITION]),
      422: jsonError("Validation failed", [Code.CRM_AMOUNT_INVALID]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  // DEAL-R6 / DEAL-R2 pre-validation guard: @hono/zod-openapi validates
  // the body against UpdateOpportunitySchema before the handler runs, and
  // the schema's "send at least one field" refine only sees the body
  // AFTER Zod strips the unknown `stage` / `leadId` keys — so a
  // stage-only patch dies with 422 and never reaches the service's
  // CRM_INVALID_TRANSITION check. This middleware (after requireAuth,
  // before the OpenAPI route) peeks at a clone of the raw JSON body —
  // the original body stays untouched for validation — and answers 409
  // in the standard domain-error envelope when the patch carries a
  // `stage` or `leadId` key. The service stays the authoritative check
  // for direct callers; this only lets HTTP requests reach the same
  // outcome instead of the 422 shadow. (Lead LP2-02, same pattern.)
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
    if (!patchHasForbiddenField(raw)) {
      await next()
      return
    }
    const errorTrans = trans({ lang: getRequestLocale() })
    return handleResult({
      c,
      result: fail({
        error: Code.CRM_INVALID_TRANSITION,
        msg: "Deal stage can only change through advance, win, lose or reopen, and lead_id cannot change",
      }),
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "opportunity",
    })
  })

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, opportunityId } = c.req.valid("param")
    const body = c.req.valid("json")

    // DEAL-R6 / DEAL-R2: the schema is not .strict() (it must not strip
    // `stage` / `leadId` silently), so the raw body goes to the service
    // alongside the validated body; a forbidden key there is rejected
    // with 409. The pre-validation guard above is what lets a
    // stage-only patch reach this point at all.
    const rawBody: unknown = await c.req.json()
    const result = await service.update(
      user.id,
      orgId,
      opportunityId,
      body,
      rawBody
    )
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "opportunity",
    })
  })

  return router
}

export default updateOpportunityRoute
