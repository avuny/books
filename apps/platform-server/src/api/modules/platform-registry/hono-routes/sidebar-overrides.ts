import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses, ok } from "@avuny/utils"
import { SidebarOverrideSchema } from "@avuny/contracts"
import { TranslationErrorCode } from "@avuny/contracts/translations"
import {
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
  PlatformSidebarOverrideErrorCode as Code,
  PlatformSidebarOverrideItemSchema,
  PlatformSidebarOverrideParamsSchema,
  PlatformSidebarOverridesSchema,
} from "@avuny/contracts/platform-admin"
import {
  platformManagementErrorsHttpMap,
  platformSidebarOverrideErrorsHttpMap,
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
  listSidebarOverrides,
  removeSidebarOverride,
  setSidebarOverride,
} from "../platform-sidebar-override.service.js"

const errorMap = {
  ...platformSidebarOverrideErrorsHttpMap,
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

/** Sidebar override editor (A3-02). */
export const createPlatformSidebarOverrideRoutes = ({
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
    path: "/platform-sidebar-overrides",
    operationId: "platformListSidebarOverrides",
    tags: ["platform-registry"],
    summary: "Stored sidebar overrides",
    middleware: need("read:platform-permission-catalog"),
    responses: {
      ...base,
      200: jsonOk("Overrides", PlatformSidebarOverridesSchema),
    },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({
      c,
      result: ok({ data: await listSidebarOverrides(db) }),
      ...opts,
    })
  )

  const put = createRoute({
    method: "put",
    path: "/platform-sidebar-overrides",
    operationId: "platformSetSidebarOverride",
    tags: ["platform-registry"],
    summary: "Create or replace an override (all fields empty removes it)",
    middleware: need("update:platform-permission-catalog"),
    request: {
      body: {
        content: { "application/json": { schema: SidebarOverrideSchema } },
      },
    },
    responses: {
      ...base,
      200: jsonOk(
        "Saved override, or null when it was removed",
        PlatformSidebarOverrideItemSchema.nullable()
      ),
      422: jsonError("Unknown key", putCodes),
    },
  })
  router.use(honoPath(put.path), requireAuth)
  router.openapi(put, async (c) =>
    handleResult({
      c,
      result: await setSidebarOverride(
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
    path: "/platform-sidebar-overrides/{kind}/{name}",
    operationId: "platformRemoveSidebarOverride",
    tags: ["platform-registry"],
    summary: "Remove an override and restore the registry value",
    middleware: need("update:platform-permission-catalog"),
    request: { params: PlatformSidebarOverrideParamsSchema },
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
      result: await removeSidebarOverride(
        db,
        c.get("platformAdmin"),
        p.kind,
        p.name,
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  return router
}
