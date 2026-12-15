import { describe, expect, it } from "vitest"
import {
  autoCollectionName,
  changedLockedFields,
  checkDeletable,
  checkLock,
  checkNoActiveBom,
  checkRequestedBatchFlag,
  checkTracking,
  checkUnitUpdate,
  modeOfSource,
  effectiveTracking,
  pickUnitChange,
  requireBaseUnit,
  requireCategory,
  selectUnitSource,
} from "./item.rules.js"

const current = {
  isInventoryTracked: true,
  isBatchTracked: false,
  isExpiryTracked: false,
  inventoryValuationMethod: "fifo" as const,
}

/** Advanced Inventory, the module that decides whether batches are a choice (#824). */
const ON = { batchModuleOn: true } as const
const OFF = { batchModuleOn: false } as const

describe("tracking", () => {
  it("batch tracking requires inventory tracking", () => {
    expect(checkTracking({ isInventoryTracked: true, isBatchTracked: true })).toBeNull()
    expect(checkTracking({ isInventoryTracked: false, isBatchTracked: false })).toBeNull()
    expect(checkTracking({ isInventoryTracked: false, isBatchTracked: true })).toMatchObject({
      error: "ITEM_BATCH_REQUIRES_TRACKING",
    })
  })
  it("expiry tracking requires both batch and inventory tracking", () => {
    expect(
      checkTracking({ isInventoryTracked: true, isBatchTracked: true, isExpiryTracked: true })
    ).toBeNull()
    expect(
      checkTracking({ isInventoryTracked: true, isBatchTracked: false, isExpiryTracked: true })
    ).toMatchObject({
      error: "ITEM_EXPIRY_REQUIRES_BATCH_AND_TRACKING",
    })
    expect(
      checkTracking({ isInventoryTracked: false, isBatchTracked: false, isExpiryTracked: true })
    ).toMatchObject({
      error: "ITEM_EXPIRY_REQUIRES_BATCH_AND_TRACKING",
    })
  })
  it("effectiveTracking applies a patch over the current flags", () => {
    expect(
      effectiveTracking({ isInventoryTracked: true, isBatchTracked: true }, { isInventoryTracked: false }, ON)
    ).toEqual({
      isInventoryTracked: false,
      isBatchTracked: false,
      isExpiryTracked: false,
    })
  })

  it("with Advanced Inventory on, batch tracking follows inventory tracking whatever the patch says", () => {
    expect(
      effectiveTracking({ isInventoryTracked: false, isBatchTracked: false }, { isInventoryTracked: true }, ON)
        .isBatchTracked
    ).toBe(true)
    expect(
      effectiveTracking({ isInventoryTracked: true, isBatchTracked: true }, { isBatchTracked: false }, ON)
        .isBatchTracked
    ).toBe(true)
  })

  it("with Advanced Inventory off, the requested flag stands on a stocked item", () => {
    expect(
      effectiveTracking({ isInventoryTracked: false, isBatchTracked: false }, { isInventoryTracked: true }, OFF)
        .isBatchTracked
    ).toBe(false)
    expect(
      effectiveTracking(
        { isInventoryTracked: false, isBatchTracked: false },
        { isInventoryTracked: true, isBatchTracked: true },
        OFF
      ).isBatchTracked
    ).toBe(true)
  })

  it("with Advanced Inventory off, the database rule still holds: no batch without inventory tracking", () => {
    const flags = effectiveTracking(
      { isInventoryTracked: true, isBatchTracked: true },
      { isInventoryTracked: false, isBatchTracked: true },
      OFF
    )
    expect(flags.isBatchTracked).toBe(false)
    expect(checkTracking(flags)).toBeNull()
  })
})

describe("unit source", () => {
  it("create needs exactly one of base unit / collection", () => {
    expect(selectUnitSource({ baseUnitId: "u" })).toEqual({ kind: "base", baseUnitId: "u" })
    expect(selectUnitSource({ unitCollectionId: "c" })).toEqual({ kind: "collection", collectionId: "c" })
    expect(selectUnitSource({})).toBeNull()
    expect(selectUnitSource({ baseUnitId: "u", unitCollectionId: "c" })).toBeNull()
  })
  it("update only reports a change when the unit really differs", () => {
    const item = { baseUnitId: "u1", unitCollectionId: "c1" }
    expect(pickUnitChange(item, {})).toBeNull()
    expect(pickUnitChange(item, { baseUnitId: "u1" })).toBeNull()
    expect(pickUnitChange(item, { unitCollectionId: "c1" })).toBeNull()
    expect(pickUnitChange(item, { baseUnitId: "u2" })).toEqual({ kind: "base", baseUnitId: "u2" })
    expect(pickUnitChange(item, { unitCollectionId: "c2" })).toEqual({ kind: "collection", collectionId: "c2" })
  })
})

describe("references", () => {
  it("category must exist and be active", () => {
    expect(requireCategory({ isActive: true })).toMatchObject({ ok: true })
    expect(requireCategory({ isActive: false })).toMatchObject({ ok: false, violation: { error: "ITEM_CATEGORY_INVALID" } })
    expect(requireCategory(null)).toMatchObject({ ok: false })
  })
  it("base unit must exist and be active", () => {
    expect(requireBaseUnit({ isActive: true })).toMatchObject({ ok: true })
    expect(requireBaseUnit(undefined)).toMatchObject({ ok: false, violation: { error: "ITEM_UNIT_INVALID" } })
  })
  it("names the automatic collection after its base unit", () => {
    expect(autoCollectionName({ name: "Meter", symbol: "m" })).toBe("Meter (m)")
  })
})

describe("locking after stock movements", () => {
  it("lists only the locked fields that actually change", () => {
    expect(changedLockedFields(current, { isInventoryTracked: true }, false)).toEqual([])
    expect(
      changedLockedFields(current, { isBatchTracked: true, inventoryValuationMethod: "weighted_average" }, true)
    ).toEqual(["unit", "isBatchTracked", "inventoryValuationMethod"])
  })
  it("a change is refused only when the item has movements", () => {
    expect(checkLock(["unit"], false)).toBeNull()
    expect(checkLock([], true)).toBeNull()
    expect(checkLock(["unit", "isBatchTracked"], true)).toMatchObject({ error: "ITEM_LOCKED_FIELD" })
  })
  it("items with history are not deletable", () => {
    expect(checkDeletable(false)).toBeNull()
    expect(checkDeletable(true)).toMatchObject({ error: "ITEM_HAS_HISTORY" })
  })
  it("blocks deactivating an item used as the output of an active BOM (R12)", () => {
    expect(checkNoActiveBom(false)).toBeNull()
    expect(checkNoActiveBom(true)).toMatchObject({ error: "ITEM_HAS_ACTIVE_BOM" })
  })
})

describe("unit lock on update (U0)", () => {
  it("no unit change is no violation", () => {
    expect(checkUnitUpdate(null, true)).toBeNull()
  })
  it("a collection change is always ITEM_UNIT_MODE_LOCKED", () => {
    expect(checkUnitUpdate({ kind: "collection", collectionId: "c" }, false)).toMatchObject({ error: "ITEM_UNIT_MODE_LOCKED" })
    expect(checkUnitUpdate({ kind: "collection", collectionId: "c" }, true)).toMatchObject({ error: "ITEM_UNIT_MODE_LOCKED" })
  })
  it("a base unit change is ITEM_BASE_UNIT_LOCKED with any transaction, ITEM_UNIT_MODE_LOCKED without", () => {
    expect(checkUnitUpdate({ kind: "base", baseUnitId: "u" }, true)).toMatchObject({ error: "ITEM_BASE_UNIT_LOCKED" })
    expect(checkUnitUpdate({ kind: "base", baseUnitId: "u" }, false)).toMatchObject({ error: "ITEM_UNIT_MODE_LOCKED" })
  })
  it("the mode follows the unit field that was sent", () => {
    expect(modeOfSource({ kind: "base", baseUnitId: "u" })).toBe("single")
    expect(modeOfSource({ kind: "collection", collectionId: "c" })).toBe("collection")
  })
})

describe("requested batch flag (#824)", () => {
  const stocked = { isInventoryTracked: true, isBatchTracked: true, isExpiryTracked: false }
  const loose = { isInventoryTracked: false, isBatchTracked: false, isExpiryTracked: false }

  it("with Advanced Inventory on, refuses isBatchTracked: false on a stocked item instead of overriding it", () => {
    const violation = checkRequestedBatchFlag({ isBatchTracked: false }, stocked, ON)
    expect(violation?.error).toBe("ITEM_BATCH_TRACKING_FOLLOWS_INVENTORY")
  })

  it("accepts the flag the rule would store", () => {
    expect(checkRequestedBatchFlag({ isBatchTracked: true }, stocked, ON)).toBeNull()
  })

  it("leaves a non-stocked item alone", () => {
    expect(checkRequestedBatchFlag({ isBatchTracked: false }, loose, ON)).toBeNull()
  })

  it("says nothing when the request does not mention the flag", () => {
    expect(checkRequestedBatchFlag({}, stocked, ON)).toBeNull()
  })

  it("with Advanced Inventory off nothing overrides the flag, so a false flag is accepted", () => {
    expect(checkRequestedBatchFlag({ isBatchTracked: false }, stocked, OFF)).toBeNull()
  })
})
