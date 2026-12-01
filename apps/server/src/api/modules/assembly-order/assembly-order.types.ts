import type {
  ActivityLogAction,
  AssemblyOrderErrorCode,
  AssemblyOrderStatus,
  PermissionKey,
  RoleErrorCode,
} from "@avuny/contracts"
import type {
  AssemblyOrder,
  AssemblyOrderComponent,
  AssemblyOrderConsumption,
  AssemblyOrderCostLine,
  AssemblyOrderOutput,
  NewAssemblyOrder,
  NewAssemblyOrderComponent,
  NewAssemblyOrderCostLine,
  NewAssemblyOrderOutput,
  Tx,
} from "@avuny/db"

export type Code = AssemblyOrderErrorCode | RoleErrorCode

export interface AssemblyOrderListFilter {
  status?: AssemblyOrderStatus
  from?: string
  to?: string
  outputItemId?: string
  warehouseId?: string
  search?: string
  offset: number
  limit: number
}

export interface AssemblyOrderAggregate {
  order: AssemblyOrder
  components: AssemblyOrderComponent[]
  outputs: AssemblyOrderOutput[]
  costLines: AssemblyOrderCostLine[]
  consumptions: AssemblyOrderConsumption[]
}

export type OrderValues = Omit<NewAssemblyOrder, "orgId" | "id" | "number">
export type ComponentValues = Omit<NewAssemblyOrderComponent, "orgId" | "id" | "assemblyOrderId">
export type OutputValues = Omit<NewAssemblyOrderOutput, "orgId" | "id" | "assemblyOrderId">
export type CostLineValues = Omit<NewAssemblyOrderCostLine, "orgId" | "id" | "assemblyOrderId">

export interface AssemblyOrderRepository {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>
  /** Allocates ASM-###### under a per organization advisory lock (R32). Call inside the create transaction. */
  nextNumber(orgId: string, tx: Tx): Promise<string>
  list(orgId: string, filter: AssemblyOrderListFilter, tx?: Tx): Promise<{ rows: AssemblyOrder[]; total: number }>
  findById(orgId: string, id: string, tx?: Tx): Promise<AssemblyOrder | null>
  /** Row lock, used before any status check that precedes a write (R23). */
  lockById(orgId: string, id: string, tx: Tx): Promise<AssemblyOrder | null>
  findAggregate(orgId: string, id: string, tx?: Tx): Promise<AssemblyOrderAggregate | null>
  /** The single output row of each listed order, for the list columns (SPEC section 7). */
  outputSummaries(
    orgId: string,
    orderIds: readonly string[],
    tx?: Tx
  ): Promise<{ assemblyOrderId: string; itemId: string; qty: string; unitId: string }[]>
  insert(
    orgId: string,
    header: OrderValues,
    number: string,
    components: readonly ComponentValues[],
    outputs: readonly OutputValues[],
    costLines: readonly CostLineValues[],
    tx: Tx
  ): Promise<{ ok: true; row: AssemblyOrder } | { ok: false; reason: "number_taken" }>
  updateHeader(
    orgId: string,
    id: string,
    patch: Partial<Pick<NewAssemblyOrder, "warehouseId" | "assemblyDate" | "bomId" | "notes" | "updatedBy">>,
    tx: Tx
  ): Promise<AssemblyOrder | null>
  replaceChildren(
    orgId: string,
    orderId: string,
    parts: {
      components?: readonly ComponentValues[]
      outputs?: readonly OutputValues[]
      costLines?: readonly CostLineValues[]
    },
    tx: Tx
  ): Promise<void>
  markCancelled(orgId: string, id: string, now: Date, tx: Tx): Promise<void>
  deleteDraft(orgId: string, id: string, tx: Tx): Promise<void>
  /** Names for DTOs. */
  itemNames(orgId: string, ids: readonly string[], tx?: Tx): Promise<Map<string, string>>
  unitSymbols(orgId: string, ids: readonly string[], tx?: Tx): Promise<Map<string, string>>
  locationNames(orgId: string, ids: readonly string[], tx?: Tx): Promise<Map<string, string>>
  warehouseNames(orgId: string, ids: readonly string[], tx?: Tx): Promise<Map<string, string>>
  costTypeNames(orgId: string, ids: readonly string[], tx?: Tx): Promise<Map<string, string>>
  batchNumbers(orgId: string, ids: readonly string[], tx?: Tx): Promise<Map<string, string>>
  bomCodes(orgId: string, ids: readonly string[], tx?: Tx): Promise<Map<string, string>>
}

export interface AssemblyItemInfo {
  isActive: boolean
  isInventoryTracked: boolean
  canAssembled: boolean
  baseUnitId: string
  unitCollectionId: string
  costPrice: string | null
  name: string
}

export interface AssemblyItemPort {
  findItem(orgId: string, itemId: string, tx?: Tx): Promise<AssemblyItemInfo | null>
  resolveUnitFactor(
    orgId: string,
    item: { baseUnitId: string; unitCollectionId: string },
    unitId: string,
    tx?: Tx
  ): Promise<string | null>
}

export interface AssemblyLocationPort {
  /** Null when the warehouse does not exist in the organization. */
  findWarehouse(orgId: string, warehouseId: string, tx?: Tx): Promise<{ isActive: boolean } | null>
  findLocation(
    orgId: string,
    locationId: string,
    tx?: Tx
  ): Promise<{ warehouseId: string; isStockable: boolean; isActive: boolean; isBlocked: boolean } | null>
}

export interface AssemblyBomSnapshot {
  id: string
  outputItemId: string
  outputBaseQty: string
  isActive: boolean
  lines: {
    id: string
    itemId: string
    unitId: string
    qty: string
    conversionFactorSnapshot: string
    baseQty: string
    scrapPercent: string
    notes: string | null
  }[]
  costLines: {
    costTypeId: string
    description: string | null
    quantity: string | null
    rateMinor: number | null
    amountMinor: number
    scalesWithQty: boolean
  }[]
}

export interface AssemblyBomPort {
  findBom(orgId: string, bomId: string, tx?: Tx): Promise<AssemblyBomSnapshot | null>
  findDefaultBomId(orgId: string, outputItemId: string, tx?: Tx): Promise<string | null>
}

export interface AssemblyCostTypePort {
  findActive(orgId: string, costTypeId: string, tx?: Tx): Promise<{ id: string; name: string } | null>
}

export interface AssemblyInventoryPort {
  /** On hand minus reserved at one location, base units (all batches). */
  availableBaseQty(orgId: string, itemId: string, locationId: string, tx?: Tx): Promise<string>
  /** Last actual unit cost, minor units per base unit (scale 10 string) or null. */
  lastUnitCostMinor(orgId: string, itemId: string, tx?: Tx): Promise<string | null>
}

export interface AssemblyOrgPort {
  findSettings(orgId: string, tx?: Tx): Promise<{ currency: string; timezone: string } | null>
}

export interface AssemblyOrderServiceDeps {
  repository: AssemblyOrderRepository
  items: AssemblyItemPort
  locations: AssemblyLocationPort
  boms: AssemblyBomPort
  costTypes: AssemblyCostTypePort
  inventory: AssemblyInventoryPort
  orgs: AssemblyOrgPort
  now?: () => Date
  permissions: {
    check(actor: { userId: string }, action: PermissionKey, scope: { resourceId: string; orgId: string }): Promise<boolean>
  }
  activityLog: {
    record(entry: {
      orgId: string
      actorId: string
      action: ActivityLogAction
      resourceId: string
      metadata?: Record<string, unknown>
    }): Promise<unknown>
  }
}
