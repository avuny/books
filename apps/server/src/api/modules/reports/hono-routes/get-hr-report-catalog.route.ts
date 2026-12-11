import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { reportsErrorMap as errors } from "../reports.error-map.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ReportCatalogResponseSchema,
  ReportErrorCode as Code
} from "@avuny/contracts/reports"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: errors.ROLE_PERMISSION_DENIED,
  HR_REPORT_MODULE_DISABLED: errors.HR_REPORT_MODULE_DISABLED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getHrReportCatalogRoute = ({ reports, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/reports/catalog",
    operationId: "getHrReportCatalog",
    tags: ["reports"],
    summary:
      "List the HR report catalog with per-report permission and source availability (plain read:hr-report; grants no report data)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Report catalog retrieved", ReportCatalogResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_REPORT_MODULE_DISABLED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const result = await reports.getCatalog(user.id, orgId)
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

export default getHrReportCatalogRoute
