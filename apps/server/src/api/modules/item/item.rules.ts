import {
  BillOfMaterialsErrorCode,
  ItemErrorCode,
  type InventoryValuationMethod,
  type ItemErrorCode as Code,
} from "@avuny/contracts"
import { pass, reject, violation, type RuleResult, type RuleViolation } from "../shared/rules.js"

/**
 * PURE business rules of items: no database, no injected services. The service loads the
 * rows, asks these functions, and orchestrates the writes.
 */

const Err = ItemErrorCode

export interface TrackingFlags {
  isInventoryTracked: boolean
  isBatchTracked: boolean
  isExpiryTracked?: boolean
}
export interface ItemTrackingSnapshot extends TrackingFlags {
  isExpiryTracked: boolean
  inventoryValuationMethod: InventoryValuationMethod
}
export type UnitSource =
  | { kind: "base"; baseUnitId: string }
  | { kind: "collection"; collectionId: string }

/** Fields that stored quantities and costs depend on: frozen once stock has moved. */
export type LockedField =
  | "unit"
  | "isInventoryTracked"
  | "isBatchTracked"
  | "isExpiryTracked"
  | "inventoryValuationMethod"

/** Batch tracking only makes sense for items whose inventory is tracked (ck_item_batch_requires_tracking). */
export function checkTracking(flags: TrackingFlags): RuleViolation<Code> | null {
  if (flags.isBatchTracked && !flags.isInventoryTracked) {
    return violation(Err.ITEM_BATCH_REQUIRES_TRACKING, "Batch tracking requires inventory tracking")
  }
  if (flags.isExpiryTracked && (!flags.isBatchTracked || !flags.isInventoryTracked)) {
    return violation(
      Err.ITEM_EXPIRY_REQUIRES_BATCH_AND_TRACKING,
      "Expiry tracking requires both inventory tracking and batch tracking"
    )
  }
  return null
}

/**
 * The tracking flags the item will have after `patch` is applied.
 *
 * Advanced Inventory decides whether batches are a choice. With the module on, batches are always
 * on for stocked items and the flag follows inventory tracking. With it off there is no batch
 * master to keep, so the requested flag stands and a stocked item may stay non-batch until the
 * module is switched on (owner decision 2026-12-09, #824).
 */
export function effectiveTracking(
  current: TrackingFlags,
  patch: Partial<TrackingFlags>,
  options: { batchModuleOn: boolean }
): TrackingFlags {
  const isInventoryTracked = patch.isInventoryTracked ?? current.isInventoryTracked
  const requestedBatch = patch.isBatchTracked ?? current.isBatchTracked ?? false
  return {
    isInventoryTracked,
    isBatchTracked: options.batchModuleOn ? isInventoryTracked : requestedBatch && isInventoryTracked,
    isExpiryTracked: patch.isExpiryTracked ?? current.isExpiryTracked ?? false,
  }
}

/**
 * A request may not ask for a batch flag the tracking rule will override (#824).
 *
 * With Advanced Inventory on, `effectiveTracking` decides the stored flag from inventory tracking:
 * batches are always on for stocked items. Accepting `isBatchTracked: false` there and storing
 * `true` would tell the caller only through a downstream refusal, so it is refused here instead.
 * With the module off nothing overrides the request, so there is nothing to refuse.
 */
export function checkRequestedBatchFlag(
  requested: { isBatchTracked?: boolean | null },
  effective: TrackingFlags,
  options: { batchModuleOn: boolean }
): RuleViolation<Code> | null {
  if (!options.batchModuleOn) return null
  if (requested.isBatchTracked === false && effective.isInventoryTracked) {
    return violation(
      Err.ITEM_BATCH_TRACKING_FOLLOWS_INVENTORY,
      "Batch tracking always follows inventory tracking for stocked items"
    )
  }
  return null
}

/** Create: exactly one of base unit / collection. (The schema enforces it; this is the safety net.) */
export function selectUnitSource(input: {
  baseUnitId?: string
  unitCollectionId?: string
}): UnitSource | null {
  if (input.unitCollectionId && !input.baseUnitId)
    return { kind: "collection", collectionId: input.unitCollectionId }
  if (input.baseUnitId && !input.unitCollectionId)
    return { kind: "base", baseUnitId: input.baseUnitId }
  return null
}

/** Update: the unit source, or null when the request does not actually change the unit. */
export function pickUnitChange(
  current: { baseUnitId: string; unitCollectionId: string },
  input: { baseUnitId?: string; unitCollectionId?: string }
): UnitSource | null {
  if (input.unitCollectionId !== undefined)
    return input.unitCollectionId === current.unitCollectionId
      ? null
      : { kind: "collection", collectionId: input.unitCollectionId }
  if (input.baseUnitId !== undefined)
    return input.baseUnitId === current.baseUnitId
      ? null
      : { kind: "base", baseUnitId: input.baseUnitId }
  return null
}

/**
 * Update never changes the unit mode, base unit or collection (rule R-A/R-B: only an explicit
 * migration does). A base unit change on an item with any transaction is the more specific
 * ITEM_BASE_UNIT_LOCKED (rule R-C); every other unit change is ITEM_UNIT_MODE_LOCKED.
 */
export function checkUnitUpdate(
  change: UnitSource | null,
  hasAnyTransaction: boolean
): RuleViolation<Code> | null {
  if (!change) return null
  if (change.kind === "base" && hasAnyTransaction)
    return violation(
      Err.ITEM_BASE_UNIT_LOCKED,
      "The base unit cannot change because the item has transactions"
    )
  return violation(
    Err.ITEM_UNIT_MODE_LOCKED,
    "The unit mode and unit of an item cannot change. Use a unit migration instead"
  )
}

/** The mode a create request asks for: derived from the unit field sent. */
export function modeOfSource(source: UnitSource): "single" | "collection" {
  return source.kind === "base" ? "single" : "collection"
}

/** An item needs an existing, active category of its own organization. */
export function requireCategory<T extends { isActive: boolean }>(
  category: T | null | undefined
): RuleResult<T, Code> {
  return category && category.isActive
    ? pass(category)
    : reject(Err.ITEM_CATEGORY_INVALID, "Choose an active category from this organization")
}

/**
 * The tax class must belong to this organization (#1654). Mirrors requireCategory:
 * a class that is not there answers with a named code, not a foreign-key error.
 */
export function requireTaxClass<T>(taxClass: T | null | undefined): RuleResult<T, Code> {
  return taxClass
    ? pass(taxClass)
    : reject(Err.ITEM_TAX_CLASS_INVALID, "Choose a tax class from this organization")
}

/** The base unit must exist in the global catalog and be active. */
export function requireBaseUnit<T extends { isActive: boolean }>(
  unit: T | null | undefined
): RuleResult<T, Code> {
  return unit && unit.isActive
    ? pass(unit)
    : reject(Err.ITEM_UNIT_INVALID, "Choose an active base unit")
}

/** Name of the collection created automatically for an item: "Meter (m)". */
export function autoCollectionName(unit: { name: string; symbol: string }): string {
  return `${unit.name} (${unit.symbol})`
}

/** Which locked fields would this change touch? */
export function changedLockedFields(
  current: ItemTrackingSnapshot,
  patch: Partial<ItemTrackingSnapshot>,
  unitChanged: boolean
): LockedField[] {
  const changed: LockedField[] = []
  if (unitChanged) changed.push("unit")
  if (patch.isInventoryTracked !== undefined && patch.isInventoryTracked !== current.isInventoryTracked)
    changed.push("isInventoryTracked")
  if (patch.isBatchTracked !== undefined && patch.isBatchTracked !== current.isBatchTracked)
    changed.push("isBatchTracked")
  if (patch.isExpiryTracked !== undefined && patch.isExpiryTracked !== current.isExpiryTracked)
    changed.push("isExpiryTracked")
  if (
    patch.inventoryValuationMethod !== undefined &&
    patch.inventoryValuationMethod !== current.inventoryValuationMethod
  )
    changed.push("inventoryValuationMethod")
  return changed
}

export function checkLock(
  changed: readonly LockedField[],
  hasMovements: boolean
): RuleViolation<Code> | null {
  return changed.length > 0 && hasMovements
    ? violation(
        Err.ITEM_LOCKED_FIELD,
        `These settings cannot change after the item has stock movements: ${changed.join(", ")}`
      )
    : null
}

/**
 * SPEC bill-of-materials R12: deactivating an item or turning off can_assembled is blocked while an
 * ACTIVE bill of materials uses the item as its output. Deactivating a component item stays allowed.
 */
export function checkNoActiveBom(hasActiveBom: boolean): RuleViolation<BillOfMaterialsErrorCode> | null {
  return hasActiveBom
    ? violation(
        BillOfMaterialsErrorCode.ITEM_HAS_ACTIVE_BOM,
        "This item is the output of an active bill of materials. Deactivate that BOM first"
      )
    : null
}

/** Items with history are deactivated, never deleted. */
export function checkDeletable(hasMovements: boolean): RuleViolation<Code> | null {
  return hasMovements
    ? violation(
        Err.ITEM_HAS_HISTORY,
        "This item has stock history. Deactivate it instead of deleting it"
      )
    : null
}

export const itemRules = {
  checkTracking,
  effectiveTracking,
  checkRequestedBatchFlag,
  selectUnitSource,
  pickUnitChange,
  checkUnitUpdate,
  modeOfSource,
  requireCategory,
  requireTaxClass,
  requireBaseUnit,
  autoCollectionName,
  changedLockedFields,
  checkLock,
  checkDeletable,
  checkNoActiveBom,
} as const

export type ItemRules = typeof itemRules
