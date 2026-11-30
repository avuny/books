import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { opportunityErrorsHttpMap as errors } from "../opportunity.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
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
  CRM_WIN_REQUIRES_CONVERTED_PARTY: errors.CRM_WIN_REQUIRES_CONVERTED_PARTY,
  CRM_PARTY_NOT_FOUND: errors.CRM_PARTY_NOT_FOUND,
  CRM_PARTY_ROLE_NOT_ACTIVE: errors.CRM_PARTY_ROLE_NOT_ACTIVE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const winOpportunityRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/crm/opportunities/{opportunityId}/win",
    operationId: "winOpportunity",
    tags: ["opportunity"],
    summary: "Win a deal in NEGOTIATION with a converted customer (DEAL-R5). Creates no Sales document.",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({
        orgId: z.string().uuid(),
        opportunityId: z.string().uuid(),
      }),
    },
    responses: {
      200: jsonOk("Deal won", OpportunityDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.CRM_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.CRM_OPPORTUNITY_NOT_FOUND,
        Code.CRM_PARTY_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.CRM_INVALID_TRANSITION,
        Code.CRM_WIN_REQUIRES_CONVERTED_PARTY,
      ]),
      422: jsonError("Unprocessable", [Code.CRM_PARTY_ROLE_NOT_ACTIVE]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, opportunityId } = c.req.valid("param")
    const result = await service.win(user.id, orgId, opportunityId)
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

export default winOpportunityRoute
