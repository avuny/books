import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { reportsErrorMap as errors } from "../reports.error-map.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ReportQuerySchema,
  PayrollCostReportResponseSchema,
  ReportErrorCode as Code
} from "@avuny/contracts/reports"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

// Payroll cost gated shell (D-REP-1/4, AC2): the service checks
// read_payroll_cost:hr-report AND read_sensitive:hr-report first (a
// caller missing either leg gets ROLE_PERMISSION_DENIED and learns
// nothing else), then the hr_reports gate, then refuses 503
// HR_REPORT_SOURCE_UNAVAILABLE until payroll (#469) merges. The 200
// shape is the future per-currency payroll-cost response; v1 never
// returns it and invents no salary figures.
const rawErrorMap = {
  ROLE_PERMISSION_DENIED: errors.ROLE_PERMISSION_DENIED,
  HR_REPORT_MODULE_DISABLED: errors.HR_REPORT_MODULE_DISABLED,
  HR_REPORT_SOURCE_UNAVAILABLE: errors.HR_REPORT_SOURCE_UNAVAILABLE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getHrPayrollCostReportRoute = ({ reports, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/reports/payroll-cost",
    operationId: "getHrPayrollCostReport",
    tags: ["reports"],
    summary:
      "Payroll cost report: requires BOTH read_payroll_cost:hr-report AND read_sensitive:hr-report, then refuses 503 HR_REPORT_SOURCE_UNAVAILABLE until payroll (#469) merges; no figures are returned",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: ReportQuerySchema,
    },
    responses: {
      200: jsonOk("Payroll cost report (future shape; v1 refuses 503 after both permission legs)", PayrollCostReportResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_REPORT_MODULE_DISABLED,
      ]),
      503: jsonError("Source unavailable", [
        Code.HR_REPORT_SOURCE_UNAVAILABLE,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const query = c.req.valid("query")
    const result = await reports.getPayrollCost(user.id, orgId, query)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "reports",
    })
  })

  return router
}

export default getHrPayrollCostReportRoute
