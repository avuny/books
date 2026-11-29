import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
  PlatformOrganizationDetailSchema,
  PlatformOrganizationErrorCode as Code,
  PlatformOrganizationListQuerySchema,
  PlatformOrganizationListSchema,
  PlatformOrganizationParamsSchema,
} from "@avuny/contracts/platform-admin"
import {
  platformManagementErrorsHttpMap,
  platformOrganizationErrorsHttpMap,
} from "../../platform-admin/platform-management.errors.js"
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
  getOrganization,
  listOrganizations,
} from "../platform-organization.service.js"

const errorMap = {
  ...platformOrganizationErrorsHttpMap,
  ...platformManagementErrorsHttpMap,
}
const codes = Object.values(Code) as [string, ...string[]]
const base = {
  404: jsonError("Not found", codes),
  409: jsonError("Conflict", codes),
  422: jsonError("Invalid", codes),
  401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
  403: jsonError("Permission denied", [MgmtCode.PERMISSION_DENIED]),
  ...globalErrorResponses,
}

/** Organizations list and detail, read only (A4-01). */
export const createPlatformOrganizationRoutes = ({
  db,
  requireAuth,
}: PlatformAuthRouteDeps) => {
  const router = createOpenAPIRouter()
  const need = [
    requireAuth,
    createRequirePlatformPermission(db, "read:platform-organization"),
  ] as [typeof requireAuth, ReturnType<typeof createRequirePlatformPermission>]
  const opts = {
    successStatus: 200 as const,
    errorMap,
    moduleName: "platform-organization",
  }

  const list = createRoute({
    method: "get",
    path: "/platform-organizations",
    operationId: "platformListOrganizations",
    tags: ["platform-organization"],
    summary: "Organizations, newest first, filtered and paginated",
    middleware: need,
    request: { query: PlatformOrganizationListQuerySchema },
    responses: {
      ...base,
      200: jsonOk("Organizations", PlatformOrganizationListSchema),
    },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({
      c,
      result: await listOrganizations(db, c.req.valid("query")),
      ...opts,
    })
  )

  const detail = createRoute({
    method: "get",
    path: "/platform-organizations/{orgId}",
    operationId: "platformGetOrganization",
    tags: ["platform-organization"],
    summary:
      "One organization: members, subscription, modules, overrides, limits",
    middleware: need,
    request: { params: PlatformOrganizationParamsSchema },
    responses: {
      ...base,
      200: jsonOk("Organization", PlatformOrganizationDetailSchema),
    },
  })
  router.use(honoPath(detail.path), requireAuth)
  router.openapi(detail, async (c) =>
    handleResult({
      c,
      result: await getOrganization(db, c.req.valid("param").orgId),
      ...opts,
    })
  )

  return router
}

export const platformOrganizationRoutes = createPlatformOrganizationRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
