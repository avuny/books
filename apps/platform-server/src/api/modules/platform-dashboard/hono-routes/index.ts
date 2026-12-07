import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  PlatformAuthErrorCode as AuthCode,
  PlatformDashboardSchema,
  PlatformManagementErrorCode as MgmtCode,
} from "@avuny/contracts/platform-admin"
import { platformManagementErrorsHttpMap } from "../../platform-admin/platform-management.errors.js"
import {
  createRequirePlatformAuth,
  createRequirePlatformPermission,
} from "../../platform-auth/platform-auth.middleware.js"
import {
  honoPath,
  jsonError,
  jsonOk,
  type PlatformAuthRouteDeps,
} from "../../platform-auth/hono-routes/_shared.js"
import { db as defaultDb } from "../../../db.js"
import { platformDashboard } from "../platform-dashboard.service.js"

const base = {
  404: jsonError("Not found", [MgmtCode.PERMISSION_DENIED]),
  409: jsonError("Conflict", [MgmtCode.PERMISSION_DENIED]),
  422: jsonError("Invalid", [MgmtCode.PERMISSION_DENIED]),
  401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
  403: jsonError("Permission denied", [MgmtCode.PERMISSION_DENIED]),
  ...globalErrorResponses,
}

/** Dashboard metrics: read only (A7-01). */
export const createPlatformDashboardRoutes = ({
  db,
  requireAuth,
}: PlatformAuthRouteDeps) => {
  const router = createOpenAPIRouter()
  const get = createRoute({
    method: "get",
    path: "/platform-dashboard",
    operationId: "platformDashboard",
    tags: ["platform-dashboard"],
    summary: "Dashboard metrics: subscriptions, trials, churn, money, jobs",
    middleware: [
      requireAuth,
      createRequirePlatformPermission(db, "read:platform-dashboard"),
    ] as const,
    request: {},
    responses: {
      ...base,
      200: jsonOk("Metrics", PlatformDashboardSchema),
    },
  })
  router.use(honoPath(get.path), requireAuth)
  router.openapi(get, async (c) =>
    handleResult({
      c,
      result: await platformDashboard(db),
      successStatus: 200 as const,
      errorMap: platformManagementErrorsHttpMap,
      moduleName: "platform-dashboard",
    })
  )
  return router
}

export const platformDashboardRoutes = createPlatformDashboardRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
