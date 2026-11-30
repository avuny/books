import type { PermissionKey } from "@avuny/contracts"
import type {
  CreateSalesOrderInput,
  UpdateSalesOrderInput,
} from "@avuny/contracts/sales-order"
import type { Result } from "@avuny/utils"
import type { createSyncRepository } from "./sync.repository.js"
import type { createSyncService } from "./sync.service.js"
import type {
  ActivityLog,
  ActivityLogEntry,
} from "../activity-log/activity-log.port.js"

export type { ActivityLog, ActivityLogEntry }

export type SyncRepository = ReturnType<typeof createSyncRepository>
export type SyncService = ReturnType<typeof createSyncService>

export interface PermissionChecker {
  check(
    subject: { userId: string },
    key: PermissionKey,
    ctx?: { orgId?: string; resourceId?: string }
  ): Promise<boolean>
}

/**
 * Sales-order boundary (lead Party-port pattern). The Sync service
 * never touches sales-order tables; it delegates create/update/delete
 * of DRAFT orders to the sales-order service, which re-validates
 * (customer, lines, prices, tax) and recomputes totals server-side.
 * The port returns the domain DTO's identity only — sync maps the
 * domain error code to a per-entry `reasonCode` string, it does not
 * re-implement the domain's error taxonomy.
 */
export interface SalesOrderPort {
  create(
    actorId: string,
    orgId: string,
    input: CreateSalesOrderInput
  ): Promise<Result<{ id: string; number: string; status: string }, string>>
  update(
    actorId: string,
    orgId: string,
    serverId: string,
    input: UpdateSalesOrderInput
  ): Promise<Result<{ id: string; number: string; status: string }, string>>
  delete(
    actorId: string,
    orgId: string,
    serverId: string
  ): Promise<Result<{ id: string }, string>>
}

/**
 * Reference-data boundary for capture re-validation. Existence only:
 * the phone's patch is checked against server master data at replay
 * (a party that was deactivated, an item that was discontinued, a
 * location that was blocked must fail visibly, not be trusted).
 *
 * Deliberately NOT a stock-balance check: the balance-level
 * availability re-check at replay lives with the Phase 2 promotion
 * step (it needs the stock engine's locked-balance read, and the
 * promotion is what deducts stock). Phase 1 validates existence and
 * records the capture; see SPEC §5.
 */
export interface ReferencePort {
  assertActiveCustomer(
    orgId: string,
    partyId: string
  ): Promise<
    | { ok: true }
    | {
        ok: false
        reason: "party_not_found" | "party_not_customer" | "party_inactive"
      }
  >
  assertItemExists(
    orgId: string,
    itemId: string
  ): Promise<{ ok: true } | { ok: false; reason: "item_not_found" | "item_inactive" }>
  assertWarehouseLocation(
    orgId: string,
    warehouseId: string,
    locationId?: string | null
  ): Promise<
    | { ok: true }
    | {
        ok: false
        reason:
          | "warehouse_not_found"
          | "location_not_found"
          | "location_not_in_warehouse"
      }
  >
}

export interface SyncServiceDeps {
  repository: SyncRepository
  permissions: PermissionChecker
  activityLog: ActivityLog
  salesOrders: SalesOrderPort
  references: ReferencePort
}
