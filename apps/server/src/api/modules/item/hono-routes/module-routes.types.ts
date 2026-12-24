import type { MiddlewareHandler } from "hono"
import type { ItemService } from "../item.types.js"
import type { ItemUnitMigrationService } from "../item-unit-migration.service.js"
import type { type RequirePermission } from "../../role/role.middleware.js"

export interface RouteDeps {
  service: ItemService
  /** Rule R-B routes only; the other item routes do not read it. */
  migration?: ItemUnitMigrationService
  requireAuth: MiddlewareHandler
  requirePermission?: RequirePermission
}
