import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  PlatformAuditExportQuerySchema,
  PlatformAuditExportSchema,
  PlatformAuditListQuerySchema,
  PlatformAuditListSchema,
  PlatformAuthErrorCode as AuthCode,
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
import {
  exportPlatformAudit,
  listPlatformAudit,
} from "../platform-audit.service.js"

const base = {
  404: jsonError("Not found", [MgmtCode.PERMISSION_DENIED]),
  409: jsonError("Conflict", [MgmtCode.PERMISSION_DENIED]),
  422: jsonError("Invalid", [MgmtCode.PERMISSION_DENIED]),
  401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
  403: jsonError("Permission denied", [MgmtCode.PERMISSION_DENIED]),
  ...globalErrorResponses,
}

/** Audit log viewer: read only (A7-01). */
export const createPlatformAuditRoutes = ({
  db,
  requireAuth,
}: PlatformAuthRouteDeps) => {
  const router = createOpenAPIRouter()
  const list = createRoute({
    method: "get",
    path: "/platform-audit",
    operationId: "platformListAudit",
    tags: ["platform-audit"],
    summary: "Audit events, newest first",
    middleware: [
      requireAuth,
      createRequirePlatformPermission(db, "read:platform-audit"),
    ] as const,
    request: { query: PlatformAuditListQuerySchema },
    responses: {
      ...base,
      200: jsonOk("Audit events", PlatformAuditListSchema),
    },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({
      c,
      result: await listPlatformAudit(db, c.req.valid("query")),
      successStatus: 200 as const,
      errorMap: platformManagementErrorsHttpMap,
      moduleName: "platform-audit",
    })
  )

  const exportRoute = createRoute({
    method: "get",
    path: "/platform-audit-export",
    operationId: "platformExportAudit",
    tags: ["platform-audit"],
    summary: "CSV of the audit log under the list's filters, capped at 5000 rows",
    middleware: [
      requireAuth,
      createRequirePlatformPermission(db, "export:platform-audit"),
    ] as const,
    request: { query: PlatformAuditExportQuerySchema },
    responses: {
      ...base,
      200: jsonOk("CSV", PlatformAuditExportSchema),
    },
  })
  router.use(honoPath(exportRoute.path), requireAuth)
  router.openapi(exportRoute, async (c) =>
    handleResult({
      c,
      result: await exportPlatformAudit(db, c.req.valid("query")),
      successStatus: 200 as const,
      errorMap: platformManagementErrorsHttpMap,
      moduleName: "platform-audit",
    })
  )
  return router
}

export const platformAuditRoutes = createPlatformAuditRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
