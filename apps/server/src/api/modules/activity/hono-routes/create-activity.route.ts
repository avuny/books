import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { activityErrorsHttpMap as errors } from "../activity.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  CreateActivitySchema,
  ActivityDtoSchema,
  ActivityErrorCode as Code,
} from "@avuny/contracts/activity"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  CRM_MODULE_DISABLED: errors.CRM_MODULE_DISABLED,
  CRM_ACTIVITY_PARENT_REQUIRED: errors.CRM_ACTIVITY_PARENT_REQUIRED,
  CRM_ACTIVITY_DUE_REQUIRED: errors.CRM_ACTIVITY_DUE_REQUIRED,
  CRM_LEAD_NOT_FOUND: errors.CRM_LEAD_NOT_FOUND,
  CRM_OPPORTUNITY_NOT_FOUND: errors.CRM_OPPORTUNITY_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createActivityRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/crm/activities",
    operationId: "activityCreate",
    tags: ["activity"],
    summary: "Create an activity on one lead or deal",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateActivitySchema } } },
    },
    responses: {
      201: jsonOk("Activity created", ActivityDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.CRM_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.CRM_LEAD_NOT_FOUND,
        Code.CRM_OPPORTUNITY_NOT_FOUND,
      ]),
      422: jsonError("Unprocessable", [
        Code.CRM_ACTIVITY_PARENT_REQUIRED,
        Code.CRM_ACTIVITY_DUE_REQUIRED,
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
      moduleName: "activity",
    })
  })

  return router
}

export default createActivityRoute
