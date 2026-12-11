import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { reportsErrorMap as errors } from "../reports.error-map.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  CertificatesReportQuerySchema,
  CertificatesReportResponseSchema,
  ReportErrorCode as Code
} from "@avuny/contracts/reports"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: errors.ROLE_PERMISSION_DENIED,
  HR_REPORT_MODULE_DISABLED: errors.HR_REPORT_MODULE_DISABLED,
  HR_REPORT_SOURCE_MODULE_DISABLED: errors.HR_REPORT_SOURCE_MODULE_DISABLED,
  // Scope-hidden reports answer HR_REPORT_NOT_FOUND (#464): an
  // unlinked own-scope actor must get the 404, not a 500.
  HR_REPORT_NOT_FOUND: errors.HR_REPORT_NOT_FOUND,
  HR_REPORT_INVALID_PERIOD: errors.HR_REPORT_INVALID_PERIOD,
  HR_REPORT_PERIOD_TOO_LONG: errors.HR_REPORT_PERIOD_TOO_LONG,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getHrCertificatesReportRoute = ({ reports, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/reports/certificates",
    operationId: "getHrCertificatesReport",
    tags: ["reports"],
    summary:
      "Expiring certificates and mandatory-training gap report (read_certificates:hr-report, withinDays window)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: CertificatesReportQuerySchema,
    },
    responses: {
      200: jsonOk("Certificates report retrieved", CertificatesReportResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_REPORT_MODULE_DISABLED,
        Code.HR_REPORT_SOURCE_MODULE_DISABLED,
      ]),
      404: jsonError("Report not found", [Code.HR_REPORT_NOT_FOUND]),
      422: jsonError("Invalid period", [
        Code.HR_REPORT_INVALID_PERIOD,
        Code.HR_REPORT_PERIOD_TOO_LONG,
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
    const result = await reports.getCertificates(user.id, orgId, query)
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

export default getHrCertificatesReportRoute
