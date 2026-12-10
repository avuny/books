import type { MiddlewareHandler } from "hono"
import type { ItemService } from "../item.types.js"
import type { ItemUnitMigrationService } from "../item-unit-migration.service.js"
import type { RequirePermissionOptions } from "../../role/role.middleware.js"
import type { PermissionKey } from "../../role/role.types.js"

export interface RouteDeps {
  service: ItemService
  /** Rule R-B routes only; the other item routes do not read it. */
  migration?: ItemUnitMigrationService
  requireAuth: MiddlewareHandler
  requirePermission?: (key: PermissionKey, options?: RequirePermissionOptions) => MiddlewareHandler
}
