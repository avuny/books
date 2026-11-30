import { and, eq } from "drizzle-orm"
import { fail, ok } from "@avuny/utils"
import {
  items,
  warehouseLocations,
  warehouses,
} from "@avuny/db"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { assertActiveRole } from "../party/index.js"
import { getPermissionChecker } from "../role/deps.js"
import { getSalesOrderService } from "../sales-order/deps.js"
import { createSyncRepository } from "./sync.repository.js"
import { createSyncService } from "./sync.service.js"
import type {
  ReferencePort,
  SalesOrderPort,
  SyncRepository,
  SyncService,
} from "./sync.types.js"

let _repoInstance: SyncRepository | undefined
let _serviceInstance: SyncService | undefined

export function getSyncRepository(): SyncRepository {
  if (!_repoInstance) {
    _repoInstance = createSyncRepository({ db })
  }
  return _repoInstance
}

/**
 * Sales-order boundary: delegates to the sales-order service and
 * normalises its Result to the port shape (identity + string error
 * code). The sync service never reads sales-order tables itself.
 *
 * ATOMICITY LIMIT (see sync.service.ts): the sales-order service has
 * no tx parameter, so its row commits separately from the sync
 * claim + change_log write. Phase 2 must thread the transaction
 * through before this path carries money.
 */
const salesOrderPort: SalesOrderPort = {
  async create(actorId, orgId, input) {
    const result = await getSalesOrderService().create(actorId, orgId, input)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({
      data: { id: result.data.id, number: result.data.number, status: result.data.status },
      msg: "Sales order created",
    })
  },
  async update(actorId, orgId, serverId, input) {
    const result = await getSalesOrderService().update(actorId, orgId, serverId, input)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({
      data: { id: result.data.id, number: result.data.number, status: result.data.status },
      msg: "Sales order updated",
    })
  },
  async delete(actorId, orgId, serverId) {
    const result = await getSalesOrderService().delete(actorId, orgId, serverId)
    if (!result.success) return fail({ error: result.error, msg: result.msg })
    return ok({ data: { id: result.data.id }, msg: "Sales order deleted" })
  },
}

/**
 * Reference-data boundary. Follows the sales-order deps precedent:
 * adapters read other modules' tables directly for existence checks
 * (never write them), and reuse the Party service's assertActiveRole
 * for customer checks. No module gate: sync is cross-module, and
 * availability is governed by the per-entity permissions
 * (push:sync / pull:sync / read:sync) plus the delegated services'
 * own permission checks. SYNC_MODULE_DISABLED is reserved for a
 * future entitlement gate.
 */
const referencePort: ReferencePort = {
  async assertActiveCustomer(orgId, partyId) {
    const res = await assertActiveRole(orgId, partyId, "CUSTOMER")
    if (res.success) return { ok: true }
    if (res.error === "PARTY_NOT_FOUND")
      return { ok: false, reason: "party_not_found" }
    if (res.error === "PARTY_ROLE_INACTIVE")
      return { ok: false, reason: "party_inactive" }
    return { ok: false, reason: "party_not_customer" }
  },
  async assertItemExists(orgId, itemId) {
    const [item] = await db
      .select({ isActive: items.isActive })
      .from(items)
      .where(and(eq(items.orgId, orgId), eq(items.id, itemId)))
      .limit(1)
    if (!item) return { ok: false, reason: "item_not_found" }
    if (!item.isActive) return { ok: false, reason: "item_inactive" }
    return { ok: true }
  },
  async assertWarehouseLocation(orgId, warehouseId, locationId) {
    const [wh] = await db
      .select({ isActive: warehouses.isActive })
      .from(warehouses)
      .where(and(eq(warehouses.orgId, orgId), eq(warehouses.id, warehouseId)))
      .limit(1)
    if (!wh || !wh.isActive) return { ok: false, reason: "warehouse_not_found" }
    if (!locationId) return { ok: true }
    const [loc] = await db
      .select({ warehouseId: warehouseLocations.warehouseId, isActive: warehouseLocations.isActive })
      .from(warehouseLocations)
      .where(and(eq(warehouseLocations.orgId, orgId), eq(warehouseLocations.id, locationId)))
      .limit(1)
    if (!loc || !loc.isActive) return { ok: false, reason: "location_not_found" }
    if (loc.warehouseId !== warehouseId)
      return { ok: false, reason: "location_not_in_warehouse" }
    return { ok: true }
  },
}

export function getSyncService(): SyncService {
  if (!_serviceInstance) {
    _serviceInstance = createSyncService({
      repository: getSyncRepository(),
      permissions: getPermissionChecker(),
      activityLog: activityLogService,
      salesOrders: salesOrderPort,
      references: referencePort,
    })
  }
  return _serviceInstance
}

export const syncRepository = new Proxy({} as SyncRepository, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getSyncRepository() as any)[prop]
  },
})

export const syncService = new Proxy({} as SyncService, {
  get(_target, prop) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (getSyncService() as any)[prop]
  },
})
