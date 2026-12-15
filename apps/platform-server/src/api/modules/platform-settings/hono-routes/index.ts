import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
  PlatformSettingsErrorCode as Code,
} from "@avuny/contracts/platform-admin"
import { NewOrgDefaultsSchema } from "@avuny/contracts/entitlement"

import {
  platformManagementErrorsHttpMap,
  platformSettingsErrorsHttpMap,
} from "../../platform-admin/platform-management.errors.js"
import {
  createRequirePlatformAuth,
  createRequirePlatformPermission,
  getRequestContext,
} from "../../platform-auth/platform-auth.middleware.js"
import {
  honoPath,
  jsonError,
  jsonOk,
  type PlatformAuthRouteDeps,
} from "../../platform-auth/hono-routes/_shared.js"
import { db as defaultDb } from "../../../db.js"
import {
  getNewOrgDefaults,
  putNewOrgDefaults,
} from "../platform-settings.service.js"

const errorMap = {
  ...platformSettingsErrorsHttpMap,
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

/** Platform-wide defaults for a new organization (#1088). */
export const createPlatformSettingsRoutes = ({
  db,
  requireAuth,
}: PlatformAuthRouteDeps) => {
  const router = createOpenAPIRouter()
  const need = (key: Parameters<typeof createRequirePlatformPermission>[1]) =>
    [requireAuth, createRequirePlatformPermission(db, key)] as [
      typeof requireAuth,
      ReturnType<typeof createRequirePlatformPermission>,
    ]
  const opts = {
    successStatus: 200 as const,
    errorMap,
    moduleName: "platform-settings",
  }

  const get = createRoute({
    method: "get",
    path: "/platform-settings/new-org-defaults",
    operationId: "platformGetNewOrgDefaults",
    tags: ["platform-settings"],
    summary: "Defaults a new organization starts on, as stored or as the code falls back",
    middleware: need("read:platform-settings"),
    responses: { ...base, 200: jsonOk("Defaults", NewOrgDefaultsSchema) },
  })
  router.use(honoPath(get.path), requireAuth)
  router.openapi(get, async (c) =>
    handleResult({ c, result: await getNewOrgDefaults(db), ...opts })
  )

  const put = createRoute({
    method: "put",
    path: "/platform-settings/new-org-defaults",
    operationId: "platformPutNewOrgDefaults",
    tags: ["platform-settings"],
    summary: "Replace the defaults a new organization starts on",
    middleware: need("update:platform-settings"),
    request: {
      body: {
        content: { "application/json": { schema: NewOrgDefaultsSchema } },
      },
    },
    responses: { ...base, 200: jsonOk("Saved defaults", NewOrgDefaultsSchema) },
  })
  router.use(honoPath(put.path), requireAuth)
  router.openapi(put, async (c) =>
    handleResult({
      c,
      result: await putNewOrgDefaults(
        db,
        c.get("platformAdmin"),
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  return router
}

export const platformSettingsRoutes = createPlatformSettingsRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
