import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { opportunityErrorsHttpMap as errors } from "../opportunity.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  LoseOpportunitySchema,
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
  CRM_LOST_REASON_REQUIRED: errors.CRM_LOST_REASON_REQUIRED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const loseOpportunityRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/crm/opportunities/{opportunityId}/lose",
    operationId: "loseOpportunity",
    tags: ["opportunity"],
    summary: "Lose a deal in NEGOTIATION with a reason (DEAL-R5)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({
        orgId: z.string().uuid(),
        opportunityId: z.string().uuid(),
      }),
      body: { content: { "application/json": { schema: LoseOpportunitySchema } } },
    },
    responses: {
      200: jsonOk("Deal marked as lost", OpportunityDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.CRM_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [Code.CRM_OPPORTUNITY_NOT_FOUND]),
      409: jsonError("Conflict", [Code.CRM_INVALID_TRANSITION]),
      422: jsonError("Unprocessable", [Code.CRM_LOST_REASON_REQUIRED]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, opportunityId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.lose(user.id, orgId, opportunityId, body)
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

export default loseOpportunityRoute
