import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { reportsErrorMap as errors } from "../reports.error-map.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ReportSnapshotListQuerySchema,
  ReportSnapshotListResponseSchema,
  ReportErrorCode as Code
} from "@avuny/contracts/reports"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: errors.ROLE_PERMISSION_DENIED,
  HR_REPORT_SNAPSHOT_MODULE_DISABLED: errors.HR_REPORT_SNAPSHOT_MODULE_DISABLED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const listHrReportSnapshotsRoute = ({ reports, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/reports/snapshots",
    operationId: "listHrReportSnapshots",
    tags: ["reports"],
    summary:
      "List captured headcount snapshots, newest month first (plain read:hr-report)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: ReportSnapshotListQuerySchema,
    },
    responses: {
      200: jsonOk("Snapshots retrieved", ReportSnapshotListResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_REPORT_SNAPSHOT_MODULE_DISABLED,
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
    const result = await reports.listSnapshots(user.id, orgId, query)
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

export default listHrReportSnapshotsRoute
