import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { attendanceErrorsHttpMap as errors } from "../attendance.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  AttendanceErrorCode as Code,
  OvertimeRuleDtoSchema,
  UpdateOvertimeRuleSchema,
} from "@avuny/contracts/attendance"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_OVERTIME_RULE_MODULE_DISABLED: errors.HR_OVERTIME_RULE_MODULE_DISABLED,
  HR_OVERTIME_RULE_NOT_FOUND: errors.HR_OVERTIME_RULE_NOT_FOUND,
  HR_OVERTIME_RULE_OVERLAP: errors.HR_OVERTIME_RULE_OVERLAP,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateOvertimeRuleRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/hr/overtime-rules/{ruleId}",
    operationId: "updateOvertimeRule",
    tags: ["attendance"],
    summary: "Update an overtime rule",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), ruleId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateOvertimeRuleSchema } } },
    },
    responses: {
      200: jsonOk("Overtime rule updated", OvertimeRuleDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_OVERTIME_RULE_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_OVERTIME_RULE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_OVERTIME_RULE_OVERLAP,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, ruleId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.updateOvertimeRule(user.id, orgId, ruleId, body)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "attendance",
    })
  })

  return router
}

export default updateOvertimeRuleRoute
