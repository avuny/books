import { createRoute } from "@hono/zod-openapi"
import {
  createOpenAPIRouter,
  handleResult,
  getRequestLocale,
} from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DashboardErrorCode as Code,
  DashboardWidgetParamsSchema,
  DashboardWidgetQuerySchema,
  DashboardWidgetResponseSchema,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requireAuth } from "../../auth/index.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { dashboardErrorsHttpMap as errors } from "../dashboard.errors.js"
import { getDashboardService } from "../deps.js"

export const getDashboardWidgetRoute = createRoute({
  method: "get",
  path: "/organizations/{orgId}/widgets/{widgetId}",
  operationId: "getDashboardWidget",
  tags: ["dashboard"],
  summary: "Get the data of one dashboard widget for a date range",
  middleware: [requireAuth] as const,
  request: {
    params: DashboardWidgetParamsSchema,
    query: DashboardWidgetQuerySchema,
  },
  responses: {
    200: jsonOk("Widget data retrieved", DashboardWidgetResponseSchema),
    403: jsonError("Forbidden", [
      RoleErrorCode.ROLE_PERMISSION_DENIED,
      Code.DASHBOARD_MODULE_NOT_ENABLED,
    ]),
    404: jsonError("Unknown widget", [Code.DASHBOARD_WIDGET_NOT_FOUND]),
    422: jsonError("Invalid range", [Code.DASHBOARD_INVALID_RANGE]),
    ...globalErrorResponses,
  },
})

const router = createOpenAPIRouter()
router.use(honoPath(getDashboardWidgetRoute.path), requireAuth)

router.openapi(getDashboardWidgetRoute, async (c) => {
  const user = c.get("user")
  const { orgId, widgetId } = c.req.valid("param")
  const query = c.req.valid("query")
  const result = await getDashboardService().getWidget(
    user.id,
    orgId,
    widgetId,
    query
  )
  c.header("Cache-Control", "private, no-store")
  return handleResult({
    c,
    result,
    successStatus: 200,
    errorMap: errors as Record<
      Code | typeof RoleErrorCode.ROLE_PERMISSION_DENIED,
      (typeof errors)[keyof typeof errors]
    >,
    errorTrans: trans({ lang: getRequestLocale() }),
    moduleName: "dashboard",
  })
})

export default router
