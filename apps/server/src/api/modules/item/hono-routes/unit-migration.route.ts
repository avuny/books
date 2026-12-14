import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { itemErrorsHttpMap as errors } from "../item.errors.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import {
  ItemErrorCode as Code,
  RoleErrorCode,
  UnitMigrationApplySchema,
  UnitMigrationPreviewInputSchema,
  UnitMigrationPreviewSchema,
  UnitMigrationResultSchema,
} from "@avuny/contracts"
import type { ItemUnitMigrationService } from "../item-unit-migration.service.js"
import type { RouteDeps } from "./module-routes.types.js"

/** The preview can only answer these, so its route declares only these. */
const previewErrors = {
  ITEM_FORBIDDEN: errors.ITEM_FORBIDDEN,
  ITEM_NOT_FOUND: errors.ITEM_NOT_FOUND,
  ITEM_UNIT_INVALID: errors.ITEM_UNIT_INVALID,
  ITEM_UNIT_COLLECTION_INVALID: errors.ITEM_UNIT_COLLECTION_INVALID,
  ITEM_UNIT_MIGRATION_FACTOR_LOCKED: errors.ITEM_UNIT_MIGRATION_FACTOR_LOCKED,
} as const

/** The apply adds the two refusals only it can produce. */
const applyErrors = {
  ...previewErrors,
  ITEM_UNIT_MIGRATION_BLOCKED: errors.ITEM_UNIT_MIGRATION_BLOCKED,
  ITEM_UNIT_MIGRATION_PREVIEW_STALE: errors.ITEM_UNIT_MIGRATION_PREVIEW_STALE,
  ITEM_UNIT_MIGRATION_PREVIEW_INVALID: errors.ITEM_UNIT_MIGRATION_PREVIEW_INVALID,
} as const

const previewErrorMap = previewErrors as unknown as Record<Code, (typeof previewErrors)[keyof typeof previewErrors]>
const applyErrorMap = applyErrors as unknown as Record<Code, (typeof applyErrors)[keyof typeof applyErrors]>

const params = z.object({ orgId: z.string().uuid(), itemId: z.string().uuid() })

/** These two routes need the migration service; the rest of the item routes do not. */
type UnitMigrationDeps = RouteDeps & { migration: ItemUnitMigrationService }

/** Rule R-B: the preview writes nothing, and the apply is the only path that moves the units. */
export const unitMigrationRoutes = ({
  migration,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: UnitMigrationDeps) => {
  const router = createOpenAPIRouter()

  const previewRoute = createRoute({
    method: "post",
    path: "/organizations/{orgId}/items/{itemId}/unit-migration/preview",
    operationId: "previewItemUnitMigration",
    tags: ["item"],
    summary: "Preview what moving an item to a unit or unit collection would change (writes nothing)",
    middleware: [requireAuth, requirePermission("migrate_units:item")] as const,
    request: {
      params,
      body: { content: { "application/json": { schema: UnitMigrationPreviewInputSchema } } },
    },
    responses: {
      200: jsonOk("Migration preview", UnitMigrationPreviewSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED, Code.ITEM_FORBIDDEN]),
      404: jsonError("Not found", [Code.ITEM_NOT_FOUND]),
      422: jsonError("Invalid request", [Code.ITEM_UNIT_INVALID, Code.ITEM_UNIT_COLLECTION_INVALID]),
      ...globalErrorResponses,
    },
  })

  const applyRoute = createRoute({
    method: "post",
    path: "/organizations/{orgId}/items/{itemId}/unit-migration/apply",
    operationId: "applyItemUnitMigration",
    tags: ["item"],
    summary: "Apply a confirmed migration preview",
    middleware: [requireAuth, requirePermission("migrate_units:item")] as const,
    request: {
      params,
      body: { content: { "application/json": { schema: UnitMigrationApplySchema } } },
    },
    responses: {
      200: jsonOk("Units migrated", UnitMigrationResultSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED, Code.ITEM_FORBIDDEN]),
      404: jsonError("Not found", [Code.ITEM_NOT_FOUND]),
      409: jsonError("Conflict", [
        Code.ITEM_UNIT_MIGRATION_BLOCKED,
        Code.ITEM_UNIT_MIGRATION_PREVIEW_STALE,
        Code.ITEM_BASE_UNIT_LOCKED,
      ]),
      422: jsonError("Invalid request", [
        Code.ITEM_UNIT_INVALID,
        Code.ITEM_UNIT_COLLECTION_INVALID,
        Code.ITEM_UNIT_MIGRATION_PREVIEW_INVALID,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(previewRoute.path), requireAuth)
  router.use(honoPath(applyRoute.path), requireAuth)

  router.openapi(previewRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, itemId } = c.req.valid("param")
    const body = c.req.valid("json")

    const result = await migration.previewUnitMigration(user.id, orgId, itemId, body)
    return handleResult({ c, result, successStatus: 200, errorMap: previewErrorMap, errorTrans, moduleName: "item" })
  })

  router.openapi(applyRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, itemId } = c.req.valid("param")
    const body = c.req.valid("json")

    const result = await migration.applyUnitMigration(user.id, orgId, itemId, body)
    return handleResult({ c, result, successStatus: 200, errorMap: applyErrorMap, errorTrans, moduleName: "item" })
  })

  return router
}

export default unitMigrationRoutes
