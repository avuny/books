import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { activityErrorsHttpMap as errors } from "../activity.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  CompleteActivitySchema,
  ActivityDtoSchema,
  ActivityErrorCode as Code,
} from "@avuny/contracts/activity"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  CRM_MODULE_DISABLED: errors.CRM_MODULE_DISABLED,
  CRM_ACTIVITY_NOT_FOUND: errors.CRM_ACTIVITY_NOT_FOUND,
  CRM_INVALID_TRANSITION: errors.CRM_INVALID_TRANSITION,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const completeActivityRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/crm/activities/{activityId}/complete",
    operationId: "activityComplete",
    tags: ["activity"],
    summary: "Complete an open task, optionally creating one follow-up task",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), activityId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CompleteActivitySchema } } },
    },
    responses: {
      200: jsonOk("Activity completed", ActivityDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.CRM_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [Code.CRM_ACTIVITY_NOT_FOUND]),
      409: jsonError("Conflict", [Code.CRM_INVALID_TRANSITION]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, activityId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.completeTask(user.id, orgId, activityId, body)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "activity",
    })
  })

  return router
}

export default completeActivityRoute
