import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { reportsErrorMap as errors } from "../reports.error-map.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  CaptureReportSnapshotSchema,
  CaptureReportSnapshotResponseSchema,
  ReportErrorCode as Code
} from "@avuny/contracts/reports"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: errors.ROLE_PERMISSION_DENIED,
  HR_REPORT_SNAPSHOT_MODULE_DISABLED: errors.HR_REPORT_SNAPSHOT_MODULE_DISABLED,
  HR_REPORT_SOURCE_MODULE_DISABLED: errors.HR_REPORT_SOURCE_MODULE_DISABLED,
  HR_REPORT_SNAPSHOT_INVALID_MONTH: errors.HR_REPORT_SNAPSHOT_INVALID_MONTH,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const captureHrReportSnapshotRoute = ({ reports, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/reports/snapshots/capture",
    operationId: "captureHrReportSnapshot",
    tags: ["reports"],
    summary:
      "Capture a month-end headcount snapshot as a new version (create:hr-report)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CaptureReportSnapshotSchema } } },
    },
    responses: {
      201: jsonOk("Snapshot captured", CaptureReportSnapshotResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_REPORT_SNAPSHOT_MODULE_DISABLED,
        Code.HR_REPORT_SOURCE_MODULE_DISABLED,
      ]),
      422: jsonError("Invalid month", [
        Code.HR_REPORT_SNAPSHOT_INVALID_MONTH,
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
    const result = await reports.captureSnapshot(user.id, orgId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "reports",
    })
  })

  return router
}

export default captureHrReportSnapshotRoute
