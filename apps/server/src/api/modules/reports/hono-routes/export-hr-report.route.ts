import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { reportsErrorMap as errors } from "../reports.error-map.js"
import { jsonError, honoPath } from "./_shared.js"
import {
  ReportExportParamSchema,
  ReportExportQuerySchema,
  ReportErrorCode as Code
} from "@avuny/contracts/reports"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

// CSV export (D-REP-15): export:hr-report plus the matching
// per-report read_* permission, and for payroll_cost the
// read_sensitive leg too (D-REP-4) — all checked in the service
// before any gate, so a refusal is the ordinary JSON error envelope
// (handleResult below) and never a CSV body. Success is the bounded
// rows of the same report as text/csv with an attachment filename
// the service generates (hr-report-<reportKey>.csv); no sensitive
// fields. An unknown reportKey never reaches the service: the
// contracts param schema is the report-key enum, so it is a
// validation refusal, not HR_REPORT_NOT_FOUND; that code is for a
// known report hidden from the actor's HR scope (#464).
const rawErrorMap = {
  ROLE_PERMISSION_DENIED: errors.ROLE_PERMISSION_DENIED,
  HR_REPORT_MODULE_DISABLED: errors.HR_REPORT_MODULE_DISABLED,
  HR_REPORT_SOURCE_MODULE_DISABLED: errors.HR_REPORT_SOURCE_MODULE_DISABLED,
  // Scope-hidden reports answer HR_REPORT_NOT_FOUND (#464): an
  // unlinked own-scope actor must get the 404, not a 500.
  HR_REPORT_NOT_FOUND: errors.HR_REPORT_NOT_FOUND,
  HR_REPORT_SNAPSHOT_NOT_FOUND: errors.HR_REPORT_SNAPSHOT_NOT_FOUND,
  HR_REPORT_INVALID_PERIOD: errors.HR_REPORT_INVALID_PERIOD,
  HR_REPORT_PERIOD_TOO_LONG: errors.HR_REPORT_PERIOD_TOO_LONG,
  HR_REPORT_SOURCE_UNAVAILABLE: errors.HR_REPORT_SOURCE_UNAVAILABLE,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const exportHrReportRoute = ({ reports, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/reports/export/{reportKey}",
    operationId: "exportHrReport",
    tags: ["reports"],
    summary:
      "Export one HR report as CSV (export:hr-report plus the matching per-report permission; payroll_cost also needs read_sensitive:hr-report, then refuses 503 until payroll merges)",
    middleware: [requireAuth] as const,
    request: {
      params: ReportExportParamSchema.extend({
        orgId: z.string().uuid(),
      }),
      query: ReportExportQuerySchema,
    },
    responses: {
      200: {
        description:
          "Report rows as CSV (Content-Disposition: attachment; filename=hr-report-<reportKey>.csv)",
        content: {
          "text/csv": { schema: z.string() },
        },
      },
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_REPORT_MODULE_DISABLED,
        Code.HR_REPORT_SOURCE_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_REPORT_NOT_FOUND,
        Code.HR_REPORT_SNAPSHOT_NOT_FOUND,
      ]),
      422: jsonError("Invalid period", [
        Code.HR_REPORT_INVALID_PERIOD,
        Code.HR_REPORT_PERIOD_TOO_LONG,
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
    const { orgId, reportKey } = c.req.valid("param")
    const query = c.req.valid("query")
    const result = await reports.exportReport(user.id, orgId, reportKey, query)
    if (!result.success) {
      // Refusals keep the JSON error envelope every other route
      // returns; only success is CSV.
      return handleResult({
        c,
        result,
        successStatus: 200,
        errorMap,
        errorTrans,
        moduleName: "reports",
      })
    }
    return c.body(result.data.csv, 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${result.data.filename}"`,
    })
  })

  return router
}

export default exportHrReportRoute
