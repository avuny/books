import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  PlatformAuthErrorCode as AuthCode,
  PlatformDisableUserSchema,
  PlatformManagementErrorCode as MgmtCode,
  PlatformRevokedSessionsSchema,
  PlatformUserDetailSchema,
  PlatformUserErrorCode as Code,
  PlatformUserListQuerySchema,
  PlatformUserListSchema,
  PlatformUserParamsSchema,
} from "@avuny/contracts/platform-admin"
import {
  platformManagementErrorsHttpMap,
  platformUserErrorsHttpMap,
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
  disableUser,
  enableUser,
  getUser,
  listUsers,
  revokeUserSessions,
} from "../platform-user.service.js"

const errorMap = {
  ...platformUserErrorsHttpMap,
  ...platformManagementErrorsHttpMap,
}
const codes = Object.values(Code) as [string, ...string[]]
const base = {
  404: jsonError("Not found", codes),
  409: jsonError("Conflict", codes),
  422: jsonError("Invalid", codes),
  401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
  403: jsonError("Permission denied", [MgmtCode.PERMISSION_DENIED, ...codes]),
  ...globalErrorResponses,
}

/** Tenant users: list, detail, disable, enable, revoke sessions (A4-03). */
export const createPlatformUserRoutes = ({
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
    moduleName: "platform-user",
  }
  const params = PlatformUserParamsSchema

  const list = createRoute({
    method: "get",
    path: "/platform-users",
    operationId: "platformListUsers",
    tags: ["platform-user"],
    summary: "Tenant users, newest first",
    middleware: need("read:platform-user"),
    request: { query: PlatformUserListQuerySchema },
    responses: { ...base, 200: jsonOk("Users", PlatformUserListSchema) },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({
      c,
      result: await listUsers(db, c.req.valid("query")),
      ...opts,
    })
  )

  const detail = createRoute({
    method: "get",
    path: "/platform-users/{userId}",
    operationId: "platformGetUser",
    tags: ["platform-user"],
    summary: "One tenant user: identity, organizations, roles, sessions",
    middleware: need("read:platform-user"),
    request: { params },
    responses: { ...base, 200: jsonOk("User", PlatformUserDetailSchema) },
  })
  router.use(honoPath(detail.path), requireAuth)
  router.openapi(detail, async (c) =>
    handleResult({
      c,
      result: await getUser(db, c.req.valid("param").userId),
      ...opts,
    })
  )

  const disable = createRoute({
    method: "post",
    path: "/platform-users/{userId}/disable",
    operationId: "platformDisableUser",
    tags: ["platform-user"],
    summary: "Disable a user and revoke every live session",
    middleware: need("disable:platform-user"),
    request: {
      params,
      body: {
        content: { "application/json": { schema: PlatformDisableUserSchema } },
      },
    },
    responses: { ...base, 200: jsonOk("User", PlatformUserDetailSchema) },
  })
  router.use(honoPath(disable.path), requireAuth)
  router.openapi(disable, async (c) =>
    handleResult({
      c,
      result: await disableUser(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").userId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const enable = createRoute({
    method: "post",
    path: "/platform-users/{userId}/enable",
    operationId: "platformEnableUser",
    tags: ["platform-user"],
    summary: "Enable a disabled user",
    middleware: need("disable:platform-user"),
    request: { params },
    responses: { ...base, 200: jsonOk("User", PlatformUserDetailSchema) },
  })
  router.use(honoPath(enable.path), requireAuth)
  router.openapi(enable, async (c) =>
    handleResult({
      c,
      result: await enableUser(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").userId,
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const revoke = createRoute({
    method: "post",
    path: "/platform-users/{userId}/revoke-sessions",
    operationId: "platformRevokeUserSessions",
    tags: ["platform-user"],
    summary: "Revoke every live session of a user",
    middleware: need("revoke_sessions:platform-user"),
    request: { params },
    responses: {
      ...base,
      200: jsonOk("Revoked count", PlatformRevokedSessionsSchema),
    },
  })
  router.use(honoPath(revoke.path), requireAuth)
  router.openapi(revoke, async (c) =>
    handleResult({
      c,
      result: await revokeUserSessions(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").userId,
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  return router
}

export const platformUserRoutes = createPlatformUserRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
