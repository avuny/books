import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses, ok } from "@avuny/utils"
import { ModuleOverrideSchema } from "@avuny/contracts/platform-admin"
import { TranslationErrorCode } from "@avuny/contracts/translations"
import {
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
  PlatformModuleOverrideErrorCode as Code,
  PlatformModuleOverrideItemSchema,
  PlatformModuleOverrideParamsSchema,
  PlatformModuleOverridesSchema,
} from "@avuny/contracts/platform-admin"
import {
  platformManagementErrorsHttpMap,
  platformModuleOverrideErrorsHttpMap,
} from "../../platform-admin/platform-management.errors.js"
import {
  createRequirePlatformPermission,
  getRequestContext,
} from "../../platform-auth/platform-auth.middleware.js"
import {
  honoPath,
  jsonError,
  jsonOk,
  type PlatformAuthRouteDeps,
} from "../../platform-auth/hono-routes/_shared.js"
import {
  listModuleOverrides,
  removeModuleOverride,
  setModuleOverride,
} from "../platform-module-override.service.js"

const errorMap = {
  ...platformModuleOverrideErrorsHttpMap,
  ...platformManagementErrorsHttpMap,
}
const codes = Object.values(Code) as [string, ...string[]]
const putCodes = [
  ...codes,
  ...Object.values(TranslationErrorCode),
] as [string, ...string[]]
const base = {
  404: jsonError("Not found", codes),
  409: jsonError("Conflict", codes),
  422: jsonError("Invalid", codes),
  401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
  403: jsonError("Permission denied", [MgmtCode.PERMISSION_DENIED]),
  ...globalErrorResponses,
}

/** Module display-name and description overrides (A3-02 follow-up, PLATFORM-ADMIN-SPEC 6). */
export const createPlatformModuleOverrideRoutes = ({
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
    moduleName: "platform-registry",
  }

  const list = createRoute({
    method: "get",
    path: "/platform-module-overrides",
    operationId: "platformListModuleOverrides",
    tags: ["platform-registry"],
    summary: "Stored module display overrides",
    middleware: need("read:platform-permission-catalog"),
    responses: {
      ...base,
      200: jsonOk("Overrides", PlatformModuleOverridesSchema),
    },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({
      c,
      result: ok({ data: await listModuleOverrides(db) }),
      ...opts,
    })
  )

  const put = createRoute({
    method: "put",
    path: "/platform-module-overrides",
    operationId: "platformSetModuleOverride",
    tags: ["platform-registry"],
    summary:
      "Create or replace a module override (all fields empty removes it)",
    middleware: need("update:platform-permission-catalog"),
    request: {
      body: {
        content: { "application/json": { schema: ModuleOverrideSchema } },
      },
    },
    responses: {
      ...base,
      200: jsonOk(
        "Saved override, or null when it was removed",
        PlatformModuleOverrideItemSchema.nullable()
      ),
      422: jsonError("Unknown module", putCodes),
    },
  })
  router.use(honoPath(put.path), requireAuth)
  router.openapi(put, async (c) =>
    handleResult({
      c,
      result: await setModuleOverride(
        db,
        c.get("platformAdmin"),
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const del = createRoute({
    method: "delete",
    path: "/platform-module-overrides/{module}",
    operationId: "platformRemoveModuleOverride",
    tags: ["platform-registry"],
    summary: "Remove an override and restore the registry value",
    middleware: need("update:platform-permission-catalog"),
    request: { params: PlatformModuleOverrideParamsSchema },
    responses: {
      ...base,
      200: jsonOk("Removed", z.object({ removed: z.boolean() })),
      404: jsonError("No override", codes),
    },
  })
  router.use(honoPath(del.path), requireAuth)
  router.openapi(del, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await removeModuleOverride(
        db,
        c.get("platformAdmin"),
        p.module,
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  return router
}
