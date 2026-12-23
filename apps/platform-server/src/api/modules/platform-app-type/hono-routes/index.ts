import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { TranslationErrorCode } from "@avuny/contracts/translations"
import {
  PlatformAppTypeCreateSchema,
  PlatformAppTypeErrorCode as Code,
  PlatformAppTypeListSchema,
  PlatformAppTypeParamsSchema,
  PlatformAppTypeSchema,
  PlatformAppTypeUpdateSchema,
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
  PlatformOrganizationAppTypeResultSchema,
  PlatformOrganizationAppTypeSchema,
  PlatformOrganizationParamsSchema,
} from "@avuny/contracts/platform-admin"
import {
  platformAppTypeErrorsHttpMap,
  platformManagementErrorsHttpMap,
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
  createAppType,
  listAppTypes,
  setOrganizationAppType,
  updateAppType,
} from "../platform-app-type.service.js"

const errorMap = {
  ...platformAppTypeErrorsHttpMap,
  ...platformManagementErrorsHttpMap,
}
const codes = Object.values(Code) as [string, ...string[]]
const writeCodes = [
  ...codes,
  ...Object.values(TranslationErrorCode),
] as [string, ...string[]]
const base = {
  404: jsonError("Not found", codes),
  409: jsonError("Conflict", codes),
  422: jsonError("Invalid", writeCodes),
  401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
  403: jsonError("Permission denied", [MgmtCode.PERMISSION_DENIED, ...codes]),
  ...globalErrorResponses,
}
const appTypeOk = jsonOk(
  "App type",
  z.object({ appType: PlatformAppTypeSchema })
)

/**
 * App types (#1772): the category above a business application. List, create
 * and update (names in both languages, deactivate), plus the organisation's
 * type setter with its both-direction refusal.
 */
export const createPlatformAppTypeRoutes = ({
  db,
  requireAuth,
}: PlatformAuthRouteDeps) => {
  const router = createOpenAPIRouter()
  const needKey = (
    key: Parameters<typeof createRequirePlatformPermission>[1]
  ) =>
    [requireAuth, createRequirePlatformPermission(db, key)] as [
      typeof requireAuth,
      ReturnType<typeof createRequirePlatformPermission>,
    ]
  const opts = {
    errorMap,
    moduleName: "platform-app-type",
  }

  const list = createRoute({
    method: "get",
    path: "/platform-app-types",
    operationId: "platformListAppTypes",
    tags: ["platform-app-type"],
    summary:
      "App types with the number of business applications inside each; a type with none shows as empty",
    middleware: needKey("read:platform-app-type"),
    responses: { ...base, 200: jsonOk("App types", PlatformAppTypeListSchema) },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({
      c,
      result: await listAppTypes(db),
      successStatus: 200 as const,
      ...opts,
    })
  )

  const create = createRoute({
    method: "post",
    path: "/platform-app-types",
    operationId: "platformCreateAppType",
    tags: ["platform-app-type"],
    summary: "Create an app type, named in both languages",
    middleware: needKey("create:platform-app-type"),
    request: {
      body: {
        content: {
          "application/json": { schema: PlatformAppTypeCreateSchema },
        },
      },
    },
    responses: { ...base, 201: appTypeOk },
  })
  router.use(honoPath(create.path), requireAuth)
  router.openapi(create, async (c) =>
    handleResult({
      c,
      result: await createAppType(
        db,
        c.get("platformAdmin"),
        c.req.valid("json"),
        getRequestContext(c)
      ),
      successStatus: 201 as const,
      ...opts,
    })
  )

  const update = createRoute({
    method: "patch",
    path: "/platform-app-types/{appTypeId}",
    operationId: "platformUpdateAppType",
    tags: ["platform-app-type"],
    summary: "Rename an app type in both languages, or deactivate it",
    middleware: needKey("update:platform-app-type"),
    request: {
      params: PlatformAppTypeParamsSchema,
      body: {
        content: {
          "application/json": { schema: PlatformAppTypeUpdateSchema },
        },
      },
    },
    responses: { ...base, 200: appTypeOk },
  })
  router.use(honoPath(update.path), requireAuth)
  router.openapi(update, async (c) =>
    handleResult({
      c,
      result: await updateAppType(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").appTypeId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      successStatus: 200 as const,
      ...opts,
    })
  )

  const setOrgType = createRoute({
    method: "put",
    path: "/platform-organizations/{orgId}/app-type",
    operationId: "platformSetOrganizationAppType",
    tags: ["platform-app-type"],
    summary:
      "Set or clear an organisation's app type; refused while it carries a business application",
    middleware: needKey("update:platform-app-type"),
    request: {
      params: PlatformOrganizationParamsSchema,
      body: {
        content: {
          "application/json": { schema: PlatformOrganizationAppTypeSchema },
        },
      },
    },
    responses: {
      ...base,
      200: jsonOk(
        "Organisation app type",
        PlatformOrganizationAppTypeResultSchema
      ),
    },
  })
  router.use(honoPath(setOrgType.path), requireAuth)
  router.openapi(setOrgType, async (c) =>
    handleResult({
      c,
      result: await setOrganizationAppType(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").orgId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      successStatus: 200 as const,
      ...opts,
    })
  )

  return router
}

export const platformAppTypeRoutes = createPlatformAppTypeRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
