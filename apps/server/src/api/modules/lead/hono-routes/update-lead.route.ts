import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { leadErrorsHttpMap as errors } from "../lead.errors.js"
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

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, leadId } = c.req.valid("param")
    const body = c.req.valid("json")
    // LEAD-R7: the schema is not .strict() (it must not strip `status`
    // silently), so the raw body goes to the service alongside the
    // validated body; a `status` key there is rejected with 409.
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
