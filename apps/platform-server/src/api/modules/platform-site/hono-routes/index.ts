import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses, ok } from "@avuny/utils"
import {
  CreateSiteBlockSchema,
  CreateSitePageSchema,
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
  PutSiteMatrixSchema,
  PutSiteSettingsSchema,
  ReorderSiteBlocksSchema,
  SiteBlockDtoSchema,
  SitePublishCheckSchema,
  SitePublishRequestSchema,
  SitePublishResultSchema,
  SiteRollbackRequestSchema,
  SiteErrorCode as Code,
  SiteMatrixRowDtoSchema,
  SitePageDetailSchema,
  SitePageSummarySchema,
  SiteSettingsDtoSchema,
  SiteVersionSummarySchema,
  UpdateSiteBlockSchema,
  UpdateSitePageSchema,
} from "@avuny/contracts/platform-admin"
import {
  platformManagementErrorsHttpMap,
  platformSiteErrorsHttpMap as errors,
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
  createSiteBlock,
  createSitePage,
  deleteSiteBlock,
  getSitePage,
  getSiteSettings,
  listSiteMatrix,
  listSitePages,
  putSiteMatrix,
  putSiteSettings,
  reorderSiteBlocks,
  updateSiteBlock,
  updateSitePage,
} from "../platform-site.service.js"
import {
  checkSite,
  listSiteVersions,
  publishSite,
  rollbackSite,
} from "../platform-site.publish.js"

const errorMap = { ...errors, ...platformManagementErrorsHttpMap }
const allCodes = Object.values(Code) as [string, ...string[]]
const pageParams = z.object({ pageId: z.string().uuid() })
const blockParams = z.object({
  pageId: z.string().uuid(),
  blockId: z.string().uuid(),
})
const settingsParams = z.object({
  key: z
    .string()
    .regex(/^[a-z][a-z0-9_]*$/, { message: "a lowercase settings key" }),
})
const base = {
  404: jsonError("Not found", allCodes),
  409: jsonError("Conflict", allCodes),
  422: jsonError("Invalid", allCodes),
  401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
  403: jsonError("Permission denied", [MgmtCode.PERMISSION_DENIED]),
  ...globalErrorResponses,
}
const body = <T extends z.ZodTypeAny>(schema: T) => ({
  content: { "application/json": { schema } },
})

/** Landing content routes (A8-01c): pages, typed blocks, global settings and the matrix. */
export const createPlatformSiteRoutes = ({
  db = defaultDb,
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
    moduleName: "platform-site",
  }

  const list = createRoute({
    method: "get",
    path: "/platform-site/pages",
    operationId: "platformListSitePages",
    tags: ["platform-site"],
    summary: "Pages of the landing site",
    middleware: need("read:platform-site"),
    responses: {
      ...base,
      200: jsonOk("Pages", z.array(SitePageSummarySchema)),
    },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({ c, result: ok({ data: await listSitePages(db) }), ...opts })
  )

  const create = createRoute({
    method: "post",
    path: "/platform-site/pages",
    operationId: "platformCreateSitePage",
    tags: ["platform-site"],
    summary: "Create a page",
    middleware: need("update:platform-site"),
    request: { body: body(CreateSitePageSchema) },
    responses: {
      ...base,
      201: jsonOk("Page", SitePageSummarySchema),
      409: jsonError("Key taken", [Code.PAGE_KEY_TAKEN]),
    },
  })
  router.use(honoPath(create.path), requireAuth)
  router.openapi(create, async (c) =>
    handleResult({
      c,
      result: await createSitePage(
        db,
        c.get("platformAdmin"),
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
      successStatus: 201 as const,
    })
  )

  const get = createRoute({
    method: "get",
    path: "/platform-site/pages/{pageId}",
    operationId: "platformGetSitePage",
    tags: ["platform-site"],
    summary: "One page with its blocks in order",
    middleware: need("read:platform-site"),
    request: { params: pageParams },
    responses: {
      ...base,
      200: jsonOk("Page", SitePageDetailSchema),
      404: jsonError("Page not found", [Code.PAGE_NOT_FOUND]),
    },
  })
  router.use(honoPath(get.path), requireAuth)
  router.openapi(get, async (c) =>
    handleResult({
      c,
      result: await getSitePage(db, c.req.valid("param").pageId),
      ...opts,
    })
  )

  const patchPage = createRoute({
    method: "patch",
    path: "/platform-site/pages/{pageId}",
    operationId: "platformUpdateSitePage",
    tags: ["platform-site"],
    summary: "Edit a page's slug, SEO fields or status",
    middleware: need("update:platform-site"),
    request: { params: pageParams, body: body(UpdateSitePageSchema) },
    responses: {
      ...base,
      200: jsonOk("Page", SitePageSummarySchema),
      404: jsonError("Page not found", [Code.PAGE_NOT_FOUND]),
    },
  })
  router.use(honoPath(patchPage.path), requireAuth)
  router.openapi(patchPage, async (c) =>
    handleResult({
      c,
      result: await updateSitePage(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").pageId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const createBlock = createRoute({
    method: "post",
    path: "/platform-site/pages/{pageId}/blocks",
    operationId: "platformCreateSiteBlock",
    tags: ["platform-site"],
    summary: "Add a block to a page",
    middleware: need("update:platform-site"),
    request: { params: pageParams, body: body(CreateSiteBlockSchema) },
    responses: {
      ...base,
      201: jsonOk("Block", SiteBlockDtoSchema),
      404: jsonError("Page not found", [Code.PAGE_NOT_FOUND]),
      422: jsonError("Unknown type or invalid data", [
        Code.BLOCK_TYPE_UNKNOWN,
        Code.BLOCK_DATA_INVALID,
      ]),
    },
  })
  router.use(honoPath(createBlock.path), requireAuth)
  router.openapi(createBlock, async (c) =>
    handleResult({
      c,
      result: await createSiteBlock(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").pageId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
      successStatus: 201 as const,
    })
  )

  const patchBlock = createRoute({
    method: "patch",
    path: "/platform-site/pages/{pageId}/blocks/{blockId}",
    operationId: "platformUpdateSiteBlock",
    tags: ["platform-site"],
    summary: "Edit a block's data or visibility",
    middleware: need("update:platform-site"),
    request: { params: blockParams, body: body(UpdateSiteBlockSchema) },
    responses: {
      ...base,
      200: jsonOk("Block", SiteBlockDtoSchema),
      404: jsonError("Page or block not found", [
        Code.PAGE_NOT_FOUND,
        Code.BLOCK_NOT_FOUND,
      ]),
      422: jsonError("Invalid data", [Code.BLOCK_DATA_INVALID]),
    },
  })
  router.use(honoPath(patchBlock.path), requireAuth)
  router.openapi(patchBlock, async (c) =>
    handleResult({
      c,
      result: await updateSiteBlock(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").pageId,
        c.req.valid("param").blockId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const deleteBlock = createRoute({
    method: "delete",
    path: "/platform-site/pages/{pageId}/blocks/{blockId}",
    operationId: "platformDeleteSiteBlock",
    tags: ["platform-site"],
    summary: "Remove a block from a page",
    middleware: need("update:platform-site"),
    request: { params: blockParams },
    responses: {
      ...base,
      200: jsonOk("Removed", z.object({ id: z.string().uuid() })),
      404: jsonError("Page or block not found", [
        Code.PAGE_NOT_FOUND,
        Code.BLOCK_NOT_FOUND,
      ]),
    },
  })
  router.use(honoPath(deleteBlock.path), requireAuth)
  router.openapi(deleteBlock, async (c) =>
    handleResult({
      c,
      result: await deleteSiteBlock(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").pageId,
        c.req.valid("param").blockId,
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const reorder = createRoute({
    method: "put",
    path: "/platform-site/pages/{pageId}/blocks/order",
    operationId: "platformReorderSiteBlocks",
    tags: ["platform-site"],
    summary: "Set the block order for a page",
    middleware: need("update:platform-site"),
    request: { params: pageParams, body: body(ReorderSiteBlocksSchema) },
    responses: {
      ...base,
      200: jsonOk("Blocks in order", z.array(SiteBlockDtoSchema)),
      404: jsonError("Page or block not found", [
        Code.PAGE_NOT_FOUND,
        Code.BLOCK_NOT_FOUND,
      ]),
    },
  })
  router.use(honoPath(reorder.path), requireAuth)
  router.openapi(reorder, async (c) =>
    handleResult({
      c,
      result: await reorderSiteBlocks(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").pageId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const settings = createRoute({
    method: "get",
    path: "/platform-site/settings",
    operationId: "platformGetSiteSettings",
    tags: ["platform-site"],
    summary: "Global site settings documents",
    middleware: need("read:platform-site"),
    responses: {
      ...base,
      200: jsonOk("Settings", z.array(SiteSettingsDtoSchema)),
    },
  })
  router.use(honoPath(settings.path), requireAuth)
  router.openapi(settings, async (c) =>
    handleResult({ c, result: ok({ data: await getSiteSettings(db) }), ...opts })
  )

  const putSettings = createRoute({
    method: "put",
    path: "/platform-site/settings/{key}",
    operationId: "platformPutSiteSettings",
    tags: ["platform-site"],
    summary: "Replace one settings document",
    middleware: need("update:platform-site"),
    request: { params: settingsParams, body: body(PutSiteSettingsSchema) },
    responses: {
      ...base,
      200: jsonOk("Settings document", SiteSettingsDtoSchema),
    },
  })
  router.use(honoPath(putSettings.path), requireAuth)
  router.openapi(putSettings, async (c) =>
    handleResult({
      c,
      result: await putSiteSettings(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").key,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const matrix = createRoute({
    method: "get",
    path: "/platform-site/matrix",
    operationId: "platformListSiteMatrix",
    tags: ["platform-site"],
    summary: "Rows of the public comparison table",
    middleware: need("read:platform-site"),
    responses: {
      ...base,
      200: jsonOk("Matrix rows", z.array(SiteMatrixRowDtoSchema)),
    },
  })
  router.use(honoPath(matrix.path), requireAuth)
  router.openapi(matrix, async (c) =>
    handleResult({ c, result: ok({ data: await listSiteMatrix(db) }), ...opts })
  )

  const putMatrix = createRoute({
    method: "put",
    path: "/platform-site/matrix",
    operationId: "platformPutSiteMatrix",
    tags: ["platform-site"],
    summary: "Replace the matrix with the given rows, in order",
    middleware: need("update:platform-site"),
    request: { body: body(PutSiteMatrixSchema) },
    responses: {
      ...base,
      200: jsonOk("Matrix rows", z.array(SiteMatrixRowDtoSchema)),
      409: jsonError("Duplicate catalog key", [Code.MATRIX_KEY_DUPLICATE]),
    },
  })
  router.use(honoPath(putMatrix.path), requireAuth)
  router.openapi(putMatrix, async (c) =>
    handleResult({
      c,
      result: await putSiteMatrix(
        db,
        c.get("platformAdmin"),
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const versions = createRoute({
    method: "get",
    path: "/platform-site/versions",
    operationId: "platformListSiteVersions",
    tags: ["platform-site"],
    summary: "Publish history, newest first",
    middleware: need("read:platform-site"),
    responses: {
      ...base,
      200: jsonOk("Versions", z.array(SiteVersionSummarySchema)),
    },
  })
  router.use(honoPath(versions.path), requireAuth)
  router.openapi(versions, async (c) =>
    handleResult({
      c,
      result: ok({ data: await listSiteVersions(db) }),
      ...opts,
    })
  )

  const publishCheck = createRoute({
    method: "post",
    path: "/platform-site/publish/check",
    operationId: "platformCheckSitePublish",
    tags: ["platform-site"],
    summary: "Every landing rule issue on the current draft, without publishing",
    middleware: need("read:platform-site"),
    responses: {
      ...base,
      200: jsonOk("Issues", SitePublishCheckSchema),
    },
  })
  router.use(honoPath(publishCheck.path), requireAuth)
  router.openapi(publishCheck, async (c) =>
    handleResult({
      c,
      result: ok({ data: await checkSite(db) }),
      ...opts,
    })
  )

  const publish = createRoute({
    method: "post",
    path: "/platform-site/publish",
    operationId: "platformPublishSite",
    tags: ["platform-site"],
    summary: "Publish the current draft as an immutable snapshot",
    middleware: need("publish:platform-site"),
    request: { body: body(SitePublishRequestSchema) },
    responses: {
      ...base,
      200: jsonOk("Published version", SitePublishResultSchema),
      422: jsonError("Validation failed", [Code.PUBLISH_VALIDATION_FAILED]),
    },
  })
  router.use(honoPath(publish.path), requireAuth)
  router.openapi(publish, async (c) =>
    handleResult({
      c,
      result: await publishSite(
        db,
        c.get("platformAdmin"),
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const rollback = createRoute({
    method: "post",
    path: "/platform-site/rollback",
    operationId: "platformRollbackSite",
    tags: ["platform-site"],
    summary: "Republish an earlier snapshot as a new version",
    middleware: need("rollback:platform-site"),
    request: { body: body(SiteRollbackRequestSchema) },
    responses: {
      ...base,
      200: jsonOk("Published version", SitePublishResultSchema),
      404: jsonError("Version not found", [Code.VERSION_NOT_FOUND]),
      409: jsonError("Not rollbackable", [
        Code.VERSION_NOT_ROLLBACKABLE,
        Code.NO_PUBLISHED_VERSION,
      ]),
    },
  })
  router.use(honoPath(rollback.path), requireAuth)
  router.openapi(rollback, async (c) =>
    handleResult({
      c,
      result: await rollbackSite(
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

export const platformSiteRoutes = createPlatformSiteRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
