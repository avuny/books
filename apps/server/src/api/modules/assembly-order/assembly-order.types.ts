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
  NewAssemblyOrderConsumption,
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
  insertConsumptions(orgId: string, rows: readonly Omit<NewAssemblyOrderConsumption, "orgId" | "id" | "createdAt" | "updatedAt">[], tx: Tx): Promise<void>
  updateOutputResult(
    orgId: string,
    outputId: string,
    patch: Partial<Pick<NewAssemblyOrderOutput, "resultBatchId" | "resultMovementLineId" | "resultCostLayerId" | "resultValueMinor">>,
    tx: Tx
  ): Promise<void>
  markPosted(
    orgId: string,
    id: string,
    patch: Partial<
      Pick<
        NewAssemblyOrder,
        | "status"
        | "currency"
        | "materialCostMinor"
        | "additionalCostMinor"
        | "totalCostMinor"
        | "consumeMovementId"
        | "produceMovementId"
        | "journalEntryId"
        | "postedAt"
        | "postedBy"
        | "updatedBy"
      >
    >,
    tx: Tx
  ): Promise<void>
  markReversed(
    orgId: string,
    id: string,
    patch: Pick<NewAssemblyOrder, "status" | "reversedAt" | "reversedBy" | "reverseReason" | "updatedBy">,
    tx: Tx
  ): Promise<void>
  /** Distinct source refs of posted movements that took the output item out of its location
   * (and batch, when tracked) after the produce movement: the documents that used the output (R28.2). */
  findOutputUsages(
    orgId: string,
    output: { itemId: string; toLocationId: string; batchId: string | null; produceMovementId: string },
    tx: Tx
  ): Promise<{ sourceType: string | null; sourceRef: string | null }[]>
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
  isBatchTracked: boolean
  isExpiryTracked: boolean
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

export interface AssemblyBatchPort {
  /** Batches with stock at a location, with their issuable flag (same source the stock engine uses, R12). */
  listAllocatable(
    orgId: string,
    itemId: string,
    locationId: string,
    tx?: Tx
  ): Promise<{ batchId: string; available: string; expiresOn: string | null; receivedAt: string; issuable: boolean }[]>
  /** Finds batches by id for validation (explicitly chosen batches). */
  findForPosting(
    orgId: string,
    ids: readonly string[],
    tx?: Tx
  ): Promise<Map<string, { itemId: string; status: string; expiresOn: string | null }>>
  /** Creates or reuses the output batch (R13). */
  ensureBatches(
    orgId: string,
    itemId: string,
    specs: readonly { number: string; manufacturedOn?: string | null; expiresOn?: string | null }[],
    tx?: Tx
  ): Promise<{ success: boolean; data?: { id: string; batchNumber: string }[] }>
}

export interface AssemblyExpiryPort {
  /** Default shelf life of an expiry tracked item (R14). */
  findExpirySettings(
    orgId: string,
    itemId: string,
    tx?: Tx
  ): Promise<{ defaultShelfLifeValue: number | null; defaultShelfLifeUnit: string | null } | null>
}

/** The stock engine the posting runs through (SPEC 2.2). */
export interface AssemblyStockPort {
  /** Reverses a posted movement (stock-movement service): a movement reverses once, never a reversal. */
  reverse(
    actorId: string | null,
    orgId: string,
    movementId: string,
    input: { note?: string | undefined },
    tx: Tx
  ): Promise<{ success: boolean; data?: any; error?: string; msg?: string }>
  post(
    actorId: string | null,
    orgId: string,
    input: {
      type: "assembly_consume" | "assembly_produce"
      sourceType: string
      sourceId: string
      sourceRef: string
      currency: string
      lines: {
        itemId: string
        batchId?: string | undefined
        fromLocationId?: string | undefined
        toLocationId?: string | undefined
        quantity: string
        cost?: { source: "INHERITED"; fromMovementId: string; additionalValueMinor?: string | undefined } | undefined
      }[]
    },
    tx: Tx,
    opts?: { engineCosted?: boolean }
  ): Promise<{ success: boolean; data?: any; error?: string; msg?: string }>
}

export interface AssemblyAccountingPort {
  /** True when the assembly date falls in a closed accounting period (R24). */
  isPeriodClosed(orgId: string, date: string, tx?: Tx): Promise<boolean>
  /** True when the organization maps the given account mapping key (R2 of section 9.2). */
  hasMapping(orgId: string, mappingKey: string, tx?: Tx): Promise<boolean>
  postBusinessEvent(
    actorId: string | null,
    orgId: string,
    event: {
      event: "assembly_cost"
      sourceId: string
      sourceRef?: string | undefined
      date: string
      description?: string | undefined
      amountMinor: string
    },
    tx?: Tx
  ): Promise<{ success: boolean; data?: { id: string }; error?: string; msg?: string }>
  /** Reverses a posted journal entry (the absorbed-cost entry of a reversed order). */
  reverseJournalEntry(
    actorId: string | null,
    orgId: string,
    id: string,
    input: { description?: string | undefined },
    tx?: Tx
  ): Promise<{ success: boolean; data?: { id: string }; error?: string; msg?: string }>
}

export interface AssemblyCostingPort {
  /** Layers one inbound movement line created (the output layer of a produce line). */
  getLayersBySourceLine(
    orgId: string,
    sourceMovementLineId: string,
    tx: Tx
  ): Promise<{ id: string; receivedQty: string; remainingQty: string }[]>
  /** Depletes exactly the layers one earlier movement line created (engine side of a produce reversal). */
  consumeLayersOfSourceLine(
    input: { orgId: string; sourceMovementLineId: string; qty: string; outgoingMovementLineId: string },
    tx: Tx
  ): Promise<{ uncoveredQty: string }>
  /** Undoes every allocation one outgoing line made (engine side of a consume reversal). */
  restoreAllocationsOfLine(orgId: string, outgoingMovementLineId: string, tx: Tx): Promise<number>
  /** True when the item costs by weighted average (the movement reversal costs it by itself). */
  isWeightedAverage(orgId: string, itemId: string, tx: Tx): Promise<boolean>
}

export interface AssemblyQuotaPort {
  consume(tx: Tx, input: { orgId: string; documentId: string }): Promise<{ ok: boolean }>
}

export interface AssemblyOrderServiceDeps {
  repository: AssemblyOrderRepository
  items: AssemblyItemPort
  locations: AssemblyLocationPort
  boms: AssemblyBomPort
  costTypes: AssemblyCostTypePort
  inventory: AssemblyInventoryPort
  orgs: AssemblyOrgPort
  batches?: AssemblyBatchPort
  itemExpiry?: AssemblyExpiryPort
  stock?: AssemblyStockPort
  costing?: AssemblyCostingPort
  accounting?: AssemblyAccountingPort
  quota?: AssemblyQuotaPort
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
