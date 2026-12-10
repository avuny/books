import { describe, expect, it } from "vitest"

import type { Item } from "@avuny/db"

import { createItemUnitMigrationService, migrationToken } from "./item-unit-migration.service.js"

const orgId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a01"
const itemId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a02"
const kg = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a03"
const g = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a04"
const litre = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a05"
const collectionId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a06"
const weightsCollection = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a07"

const unit = (id: string, name: string) =>
  ({ id, name, symbol: name.toLowerCase(), isActive: true }) as never

const item = (overrides: Partial<Item> = {}): Item =>
  ({
    id: itemId,
    orgId,
    name: "Sack",
    unitMode: "collection",
    baseUnitId: kg,
    unitCollectionId: collectionId,
    unitPrices: [],
    ...overrides,
  }) as unknown as Item

const setup = (options: {
  item?: Item
  hasAnyTransaction?: boolean
  counts?: { batches: number; transactionRows: number }
  footprint?: { stockBalances: number; costLayers: number }
  weights?: { unitId: string; conversionFactor: string }[]
} = {}) => {
  const service = createItemUnitMigrationService({
    repository: {
      findById: async () => options.item ?? item(),
      countUnitMigrationFootprint: async () => options.footprint ?? { stockBalances: 2, costLayers: 3 },
    } as never,
    unitRepository: {
      findUnitsByIds: async (ids: string[]) => [unit(ids[0]!, ids[0] === kg ? "kg" : "g")],
      findCollection: async (_org: string, id: string) =>
        id === weightsCollection ? ({ id, baseUnitId: g } as never) : ({ id, baseUnitId: kg } as never),
      listCollectionUnits: async () =>
        (options.weights ?? [
          { unitId: kg, conversionFactor: "1000" },
          { unitId: g, conversionFactor: "1" },
        ]).map((w) => ({ unit: unit(w.unitId, "u"), conversionFactor: w.conversionFactor }) as never),
    } as never,
    transactions: {
      hasAny: async () => options.hasAnyTransaction ?? false,
      count: async () => options.counts ?? { batches: 1, transactionRows: 4 },
    },
    clock: () => new Date("2026-12-10T10:00:00.000Z"),
  })
  return service
}

describe("unit migration preview", () => {
  it("keeps the factor at 1 and reports what it would touch when the base unit stays", async () => {
    const res = await setup().previewUnitMigration("user", orgId, itemId, {
      unitMode: "collection",
      unitCollectionId: collectionId,
    })
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.factor).toBe("1")
    expect(res.data.blockers).toEqual([])
    expect(res.data.from).toMatchObject({ unitMode: "collection", baseUnitId: kg })
    expect(res.data.to).toMatchObject({ unitMode: "collection", baseUnitId: kg, unitCollectionId: collectionId })
    expect(res.data.affected).toEqual({ stockBalances: 2, costLayers: 3, batches: 1, transactionRows: 4 })
  })

  it("refuses a base-unit change once the item has any transaction", async () => {
    const res = await setup({ hasAnyTransaction: true }).previewUnitMigration("user", orgId, itemId, {
      unitMode: "collection",
      unitCollectionId: weightsCollection,
    })
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.blockers).toEqual([{ code: "BASE_UNIT_LOCKED", count: 1 }])
  })

  it("converts by the target's factor when nothing blocks the change", async () => {
    const res = await setup().previewUnitMigration("user", orgId, itemId, {
      unitMode: "collection",
      unitCollectionId: weightsCollection,
    })
    expect(res.success).toBe(true)
    if (!res.success) return
    // The target collection's base is g and it carries kg at 1000 g per kg.
    expect(res.data.factor).toBe("1000")
    expect(res.data.blockers).toEqual([])
  })

  it("says so when nothing states how the two base units relate", async () => {
    const res = await setup({ weights: [{ unitId: litre, conversionFactor: "1" }] }).previewUnitMigration(
      "user",
      orgId,
      itemId,
      { unitMode: "collection", unitCollectionId: weightsCollection }
    )
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.blockers).toEqual([{ code: "NO_CONVERSION_FACTOR", count: 1 }])
  })

  it("classifies per-unit prices as kept, converted or cleared", async () => {
    const withPrices = item({
      unitPrices: [
        { price: { unitId: g }, unit: unit(g, "g") },
        { price: { unitId: kg }, unit: unit(kg, "kg") },
        { price: { unitId: litre }, unit: unit(litre, "l") },
      ],
    } as never)
    const res = await setup({ item: withPrices }).previewUnitMigration("user", orgId, itemId, {
      unitMode: "collection",
      unitCollectionId: weightsCollection,
    })
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.unitPrices).toEqual({ kept: [g], converted: [kg], cleared: [litre] })
  })

  it("returns the item's error when the unit does not exist", async () => {
    const service = createItemUnitMigrationService({
      repository: { findById: async () => item(), countUnitMigrationFootprint: async () => ({ stockBalances: 0, costLayers: 0 }) } as never,
      unitRepository: {
        findUnitsByIds: async () => [],
        findCollection: async () => null,
        listCollectionUnits: async () => [],
      } as never,
    })
    const res = await service.previewUnitMigration("user", orgId, itemId, { unitMode: "single", baseUnitId: litre })
    expect(res.success).toBe(false)
    if (res.success) return
    expect(res.error).toBe("ITEM_UNIT_INVALID")
  })
})

describe("migration token", () => {
  const preview = {
    from: { unitMode: "collection" as const, baseUnitId: kg, unitCollectionId: collectionId },
    to: { unitMode: "collection" as const, baseUnitId: kg, unitCollectionId: collectionId },
    factor: "1",
    affected: { stockBalances: 1, costLayers: 0, batches: 0, transactionRows: 2 },
    unitPrices: { kept: [], converted: [], cleared: [] },
    blockers: [],
  }
  const expiresAt = new Date("2026-12-10T10:15:00.000Z")

  it("is stable for the same preview and expiry", () => {
    expect(migrationToken(itemId, preview, expiresAt)).toBe(migrationToken(itemId, preview, expiresAt))
  })

  it("changes when the data the preview reported changes", () => {
    const moved = { ...preview, affected: { ...preview.affected, transactionRows: 3 } }
    expect(migrationToken(itemId, moved, expiresAt)).not.toBe(migrationToken(itemId, preview, expiresAt))
  })
})
