import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses, ok } from "@avuny/utils"
import {
  PlatformAuthErrorCode as AuthCode,
  PlatformCreateSeedChangeSchema,
  PlatformManagementErrorCode as MgmtCode,
  PlatformRoleDefaultsSchema,
  PlatformSeedChangeErrorCode as Code,
  PlatformSeedChangeParamsSchema,
  PlatformSeedChangeSchema,
  PlatformSeedChangesSchema,
} from "@avuny/contracts/platform-admin"
import {
  platformManagementErrorsHttpMap,
  platformSeedChangeErrorsHttpMap,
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
  closeSeedChange,
  createSeedChange,
  exportSeedChange,
  getRoleDefaults,
  listSeedChanges,
} from "../platform-seed-change.service.js"

const errorMap = {
  ...platformSeedChangeErrorsHttpMap,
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

/** Default grants of built-in tenant roles: viewer plus reviewed change requests (A3-03, Q19b). */
export const createPlatformSeedChangeRoutes = ({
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
    moduleName: "platform-seed-change",
  }
  const idParams = { params: PlatformSeedChangeParamsSchema }

  const defaults = createRoute({
    method: "get",
    path: "/platform-role-defaults",
    operationId: "platformGetRoleDefaults",
    tags: ["platform-seed-change"],
    summary: "Default grants of the built-in tenant roles, as defined in code",
    middleware: need("read:platform-permission-catalog"),
    responses: { ...base, 200: jsonOk("Roles", PlatformRoleDefaultsSchema) },
  })
  router.use(honoPath(defaults.path), requireAuth)
  router.openapi(defaults, async (c) =>
    handleResult({ c, result: ok({ data: getRoleDefaults() }), ...opts })
  )

  const list = createRoute({
    method: "get",
    path: "/platform-seed-changes",
    operationId: "platformListSeedChanges",
    tags: ["platform-seed-change"],
    summary: "Seed change requests with their current diff",
    middleware: need("read:platform-permission-catalog"),
    responses: { ...base, 200: jsonOk("Requests", PlatformSeedChangesSchema) },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({
      c,
      result: ok({ data: await listSeedChanges(db) }),
      ...opts,
    })
  )

  const create = createRoute({
    method: "post",
    path: "/platform-seed-changes",
    operationId: "platformCreateSeedChange",
    tags: ["platform-seed-change"],
    summary:
      "Propose a change to a built-in role's default grants. Applies nothing.",
    middleware: need("update:platform-permission-catalog"),
    request: {
      body: {
        content: {
          "application/json": { schema: PlatformCreateSeedChangeSchema },
        },
      },
    },
    responses: { ...base, 200: jsonOk("Request", PlatformSeedChangeSchema) },
  })
  router.use(honoPath(create.path), requireAuth)
  router.openapi(create, async (c) =>
    handleResult({
      c,
      result: await createSeedChange(
        db,
        c.get("platformAdmin"),
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const exp = createRoute({
    method: "post",
    path: "/platform-seed-changes/{id}/export",
    operationId: "platformExportSeedChange",
    tags: ["platform-seed-change"],
    summary: "Mark exported and return the patch for the registry",
    middleware: need("update:platform-permission-catalog"),
    request: idParams,
    responses: {
      ...base,
      200: jsonOk("Request with patch", PlatformSeedChangeSchema),
    },
  })
  router.use(honoPath(exp.path), requireAuth)
  router.openapi(exp, async (c) =>
    handleResult({
      c,
      result: await exportSeedChange(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").id,
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const close = createRoute({
    method: "post",
    path: "/platform-seed-changes/{id}/close",
    operationId: "platformCloseSeedChange",
    tags: ["platform-seed-change"],
    summary: "Close a request (done in code, or dropped)",
    middleware: need("update:platform-permission-catalog"),
    request: idParams,
    responses: { ...base, 200: jsonOk("Request", PlatformSeedChangeSchema) },
  })
  router.use(honoPath(close.path), requireAuth)
  router.openapi(close, async (c) =>
    handleResult({
      c,
      result: await closeSeedChange(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").id,
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  return router
}

export const platformSeedChangeRoutes = createPlatformSeedChangeRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
