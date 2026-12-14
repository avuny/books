import type {
  ActivityLogAction,
  BillOfMaterialsErrorCode,
  BomCostLineInput,
  BomLineInput,
  PermissionKey,
  RoleErrorCode,
} from "@avuny/contracts"
import type { BillOfMaterials, BomCostLine, BomLine, NewBillOfMaterials, NewBomCostLine, NewBomLine, Tx } from "@avuny/db"

export type Code = BillOfMaterialsErrorCode | RoleErrorCode

export interface BomListFilter {
  outputItemId?: string
  active?: boolean
  search?: string
  offset: number
  limit: number
}

export interface BomWithLines {
  bom: BillOfMaterials
  lines: BomLine[]
  costLines: BomCostLine[]
}

export interface BillOfMaterialsRepository {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>
  list(orgId: string, filter: BomListFilter, tx?: Tx): Promise<{ rows: BillOfMaterials[]; total: number }>
  findById(orgId: string, id: string, tx?: Tx): Promise<BillOfMaterials | null>
  findByIdWithLines(orgId: string, id: string, tx?: Tx): Promise<BomWithLines | null>
  /** Case-insensitive code match in any status (the unique index is case-insensitive too). */
  findByCode(orgId: string, code: string, exceptId?: string, tx?: Tx): Promise<BillOfMaterials | null>
  /** Names of the given items (for cycle chains and DTOs). */
  itemNames(orgId: string, itemIds: readonly string[], tx?: Tx): Promise<Map<string, string>>
  unitSymbols(orgId: string, unitIds: readonly string[], tx?: Tx): Promise<Map<string, string>>
  costTypeNames(orgId: string, costTypeIds: readonly string[], tx?: Tx): Promise<Map<string, string>>
  lineCounts(orgId: string, bomIds: readonly string[], tx?: Tx): Promise<Map<string, number>>
  /** Components map over ALL active BOMs of the org: output item -> component item ids (R8). */
  activeComponentsMap(orgId: string, tx?: Tx): Promise<Map<string, string[]>>
  /** Active BOMs whose output is the item (R12, panels). */
  listForOutputItem(orgId: string, itemId: string, tx?: Tx): Promise<BillOfMaterials[]>
  /** BOMs that use the item as a component ("Used in"). */
  listUsingItem(orgId: string, itemId: string, tx?: Tx): Promise<BillOfMaterials[]>
  hasActiveBomWithOutput(orgId: string, itemId: string, tx?: Tx): Promise<boolean>
  /** The active default BOM of an output item, when one exists. */
  findActiveDefault(orgId: string, outputItemId: string, tx?: Tx): Promise<BillOfMaterials | null>
  countActiveForOutputItem(orgId: string, outputItemId: string, exceptId?: string, tx?: Tx): Promise<number>
  insert(
    orgId: string,
    header: Omit<NewBillOfMaterials, "orgId" | "id">,
    lines: readonly Omit<NewBomLine, "orgId" | "id" | "bomId">[],
    costLines: readonly Omit<NewBomCostLine, "orgId" | "id" | "bomId">[],
    tx: Tx
  ): Promise<{ ok: true; row: BillOfMaterials } | { ok: false; reason: "code_taken" }>
  updateHeader(
    orgId: string,
    id: string,
    patch: Partial<
      Pick<
        NewBillOfMaterials,
        "code" | "name" | "outputItemId" | "outputUnitId" | "outputQty" | "outputConversionFactorSnapshot" | "outputBaseQty" | "notes" | "isActive" | "isDefault" | "updatedBy"
      >
    >,
    tx?: Tx
  ): Promise<{ ok: true; row: BillOfMaterials } | { ok: false; reason: "code_taken" | "not_found" }>
  replaceLines(
    orgId: string,
    bomId: string,
    lines: readonly Omit<NewBomLine, "orgId" | "id" | "bomId">[] | undefined,
    costLines: readonly Omit<NewBomCostLine, "orgId" | "id" | "bomId">[] | undefined,
    tx: Tx
  ): Promise<void>
  /** Clears is_default on every other BOM of the output item. Returns in the same transaction. */
  clearDefault(orgId: string, outputItemId: string, exceptId: string | undefined, tx: Tx): Promise<void>
  deleteById(orgId: string, id: string, tx?: Tx): Promise<void>
}

/** Item facts the BOM service validates against (R2, R5) plus the estimate cost price. */
export interface BomItemPort {
  findItem(
    orgId: string,
    itemId: string,
    tx?: Tx
  ): Promise<{
    isActive: boolean
    isInventoryTracked: boolean
    canAssembled: boolean
    baseUnitId: string
    unitCollectionId: string
    costPrice: string | null
    name: string
  } | null>
  /** Unit must be the item's base unit or a defined conversion; returns the factor to base. */
  resolveUnitFactor(
    orgId: string,
    item: { baseUnitId: string; unitCollectionId: string },
    unitId: string,
    tx?: Tx
  ): Promise<string | null>
}

export interface BomCostTypePort {
  findActive(orgId: string, costTypeId: string, tx?: Tx): Promise<{ id: string; name: string } | null>
}

/** On hand minus reserved per warehouse, through the inventory read port (SPEC section 9). */
export interface BomAvailabilityPort {
  availableBaseQty(orgId: string, itemId: string, warehouseId: string, tx?: Tx): Promise<string>
}

/** Last actual cost where known (SPEC section 6): the cost pool's last unit cost, minor per base unit. */
export interface BomCostPort {
  lastUnitCostMinor(orgId: string, itemId: string, tx?: Tx): Promise<string | null>
}

/** Assembly orders reference BOMs from phase 4 on; until then nothing references them. */
export interface BomOrderUsagePort {
  isReferenced(orgId: string, bomId: string, tx?: Tx): Promise<boolean>
}

export interface BomOrgPort {
  findCurrency(orgId: string, tx?: Tx): Promise<string | null>
}

export interface BillOfMaterialsServiceDeps {
  repository: BillOfMaterialsRepository
  items: BomItemPort
  costTypes: BomCostTypePort
  availability: BomAvailabilityPort
  costs: BomCostPort
  orderUsage: BomOrderUsagePort
  orgs: BomOrgPort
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

export type { BomLineInput, BomCostLineInput }
