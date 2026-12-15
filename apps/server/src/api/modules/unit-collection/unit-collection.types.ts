import type { Tx } from "@avuny/db"
import type { UnitCollectionRepository } from "./unit-collection.repository.js"
import type { UnitCollectionRules } from "./unit-collection.rules.js"
import type { createUnitCollectionService } from "./unit-collection.service.js"
import type { ActivityLog, ActivityLogEntry } from "../activity-log/activity-log.port.js"
import type { PermissionChecker } from "../role/index.js"

export type { UnitCollectionRepository, PermissionChecker }
export type UnitCollectionService = ReturnType<typeof createUnitCollectionService>

/** Plan gate: extra units in a collection are a paid feature. */
export interface UnitCollectionPlanFeatures {
  has(orgId: string, feature: "extraUnits"): Promise<boolean>
}

export type { ActivityLog, ActivityLogEntry }

/** The one definition of "this item has a transaction", owned by the item module (U0, rule R-C). */
export interface ItemTransactionsPort {
  hasAnyTransaction(orgId: string, itemId: string, tx?: Tx): Promise<boolean>
  /** Batch form for read paths: true when ANY of the items has a transaction (#1294). */
  hasAnyTransactionForItems(orgId: string, itemIds: readonly string[], tx?: Tx): Promise<boolean>
}

export interface UnitCollectionServiceDeps {
  repository: UnitCollectionRepository
  /** Used by the collection guard: a factor cannot change once an item on it has a transaction. */
  items?: ItemTransactionsPort
  permissions?: PermissionChecker
  features?: UnitCollectionPlanFeatures
  activityLog?: ActivityLog
  /** Pure business rules. */
  rules?: UnitCollectionRules
}

