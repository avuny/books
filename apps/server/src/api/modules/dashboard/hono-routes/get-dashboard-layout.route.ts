import { createRoute } from "@hono/zod-openapi"
import {
  createOpenAPIRouter,
  handleResult,
  getRequestLocale,
} from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  DashboardLayoutSchema,
  DashboardOrgParamsSchema,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requireAuth } from "../../auth/index.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { dashboardErrorsHttpMap as errors } from "../dashboard.errors.js"
import { getDashboardService } from "../deps.js"

export const getDashboardLayoutRoute = createRoute({
  method: "get",
  path: "/organizations/{orgId}/layout",
  operationId: "getDashboardLayout",
  tags: ["dashboard"],
  summary:
    "List the dashboard widgets the current user may see, in display order",
  middleware: [requireAuth] as const,
  request: { params: DashboardOrgParamsSchema },
  responses: {
    200: jsonOk("Dashboard layout retrieved", DashboardLayoutSchema),
    403: jsonError("Not a member of this organization", [
      RoleErrorCode.ROLE_PERMISSION_DENIED,
    ]),
    ...globalErrorResponses,
  },
})

const router = createOpenAPIRouter()
router.use(honoPath(getDashboardLayoutRoute.path), requireAuth)

router.openapi(getDashboardLayoutRoute, async (c) => {
  const user = c.get("user")
  const { orgId } = c.req.valid("param")
  const result = await getDashboardService().getLayout(user.id, orgId)
  // The answer depends on the caller's permissions: never let a shared cache store it.
  c.header("Cache-Control", "private, no-store")
  return handleResult({
    c,
    result,
    successStatus: 200,
    errorMap: { ROLE_PERMISSION_DENIED: errors.ROLE_PERMISSION_DENIED },
    errorTrans: trans({ lang: getRequestLocale() }),
    moduleName: "dashboard",
  })
})

export default router
