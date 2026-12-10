import { describe, expect, it, vi } from "vitest"

import type { Item } from "@avuny/db"

import { createItemUnitMigrationService, migrationToken } from "./item-unit-migration.service.js"

const orgId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a01"
const itemId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a02"
const kg = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a03"
const g = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a04"
const litre = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a05"
const collectionId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a06"
const weightsCollection = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a07"
const migrationId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a08"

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
    costPrice: null,
    sellingPrice: null,
    ...overrides,
  }) as unknown as Item

type Price = { price: { unitId: string; costPrice: string | null; sellingPrice: string | null }; unit: unknown }

const setup = (options: {
  item?: Item
  prices?: Price[]
  hasAnyTransaction?: boolean
  counts?: { batches: number; transactionRows: number }
  footprint?: { stockBalances: number; costLayers: number }
  weights?: { unitId: string; conversionFactor: string }[]
  now?: () => Date
} = {}) => {
  const written = {
    unitPrices: undefined as unknown,
    patch: undefined as unknown,
    migration: undefined as unknown,
    quantities: [] as string[],
    logged: [] as unknown[],
  }
  const service = createItemUnitMigrationService({
    repository: {
      findDetail: async () => ({ item: options.item ?? item(), unitPrices: options.prices ?? [] }) as never,
      countUnitMigrationFootprint: async () => options.footprint ?? { stockBalances: 2, costLayers: 3 },
      transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({}),
      lockOrgItems: async () => {},
      updateItem: async (_org: string, _id: string, patch: unknown) => {
        written.patch = patch
        return { ok: true, row: options.item ?? item() }
      },
      replaceUnitPrices: async (_org: string, _id: string, rows: unknown) => {
        written.unitPrices = rows
      },
      convertInventoryQuantities: async (_org: string, _id: string, factor: string) => {
        written.quantities.push(`stock:${factor}`)
      },
      convertCostLayerQuantities: async (_org: string, _id: string, factor: string) => {
        written.quantities.push(`layers:${factor}`)
      },
      insertUnitMigration: async (values: unknown) => {
        written.migration = values
        return { id: migrationId, appliedAt: new Date("2026-12-10T10:01:00.000Z") }
      },
    } as never,
    unitRepository: {
      findUnitsByIds: async (ids: string[]) => [unit(ids[0]!, ids[0] === kg ? "kg" : "g")],
      findCollection: async (_org: string, id: string) =>
        id === weightsCollection ? ({ id, baseUnitId: g } as never) : ({ id, baseUnitId: kg } as never),
      listCollectionUnits: async () =>
        (options.weights ?? [
          { unitId: kg, conversionFactor: "1000" },
          { unitId: g, conversionFactor: "1" },
        ]).map(
          (w) =>
            ({
              unit: unit(w.unitId, "u"),
              link: { unitId: w.unitId, conversionFactor: w.conversionFactor },
            }) as never
        ),
      insertCollection: async (values: unknown) => ({ id: "new-collection", ...(values as object) }) as never,
      insertCollectionUnits: async () => {},
    } as never,
    transactions: {
      hasAny: async () => options.hasAnyTransaction ?? false,
      count: async () => options.counts ?? { batches: 1, transactionRows: 4 },
    },
    activityLog: {
      log: async (entry: unknown) => {
        written.logged.push(entry)
      },
    },
    clock: options.now ?? (() => new Date("2026-12-10T10:00:00.000Z")),
  })
  return { service, written }
}

describe("unit migration preview", () => {
  it("keeps the factor at 1 and reports what it would touch when the base unit stays", async () => {
    const res = await setup().service.previewUnitMigration("user", orgId, itemId, {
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
    const res = await setup({ hasAnyTransaction: true }).service.previewUnitMigration("user", orgId, itemId, {
      unitMode: "collection",
      unitCollectionId: weightsCollection,
    })
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.blockers).toEqual([{ code: "BASE_UNIT_LOCKED", count: 1 }])
  })

  it("converts by the target's factor when nothing blocks the change", async () => {
    const res = await setup().service.previewUnitMigration("user", orgId, itemId, {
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
    const res = await setup({ weights: [{ unitId: litre, conversionFactor: "1" }] }).service.previewUnitMigration(
      "user",
      orgId,
      itemId,
      { unitMode: "collection", unitCollectionId: weightsCollection }
    )
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.blockers).toEqual([{ code: "NO_CONVERSION_FACTOR", count: 1 }])
  })

  it("refuses a factor the request supplies for a unit the target collection already carries", async () => {
    // The stored factor is what the money uses; a body that restates it is refused, not obeyed.
    const res = await setup().service.previewUnitMigration("user", orgId, itemId, {
      unitMode: "collection",
      unitCollectionId: weightsCollection,
      factors: [{ unitId: kg, conversionFactor: "1" }],
    })
    expect(res.success).toBe(false)
    if (res.success) return
    expect(res.error).toBe("ITEM_UNIT_MIGRATION_FACTOR_LOCKED")
    expect(res.msg).toContain("kg")
  })

  it("takes a supplied factor for a unit the target collection does not carry yet", async () => {
    const res = await setup({ weights: [{ unitId: g, conversionFactor: "1" }] }).service.previewUnitMigration(
      "user",
      orgId,
      itemId,
      {
        unitMode: "collection",
        unitCollectionId: weightsCollection,
        factors: [{ unitId: kg, conversionFactor: "1000" }],
      }
    )
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.factor).toBe("1000")
    expect(res.data.blockers).toEqual([])
  })

  it("leaves the stored ratio on the money path when a request tries to override it", async () => {
    const s = setup({
      item: item({ sellingPrice: "120" }),
      footprint: { stockBalances: 0, costLayers: 0 },
      counts: { batches: 0, transactionRows: 0 },
    })
    const honest = await s.service.previewUnitMigration("user", orgId, itemId, {
      unitMode: "collection",
      unitCollectionId: weightsCollection,
    })
    if (!honest.success) throw new Error("preview failed")
    expect(honest.data.factor).toBe("1000")
    expect(honest.data.basePrices.sellingPrice).toBe("0.12")

    const overridden = await s.service.previewUnitMigration("user", orgId, itemId, {
      unitMode: "collection",
      unitCollectionId: weightsCollection,
      factors: [{ unitId: kg, conversionFactor: "1" }],
    })
    expect(overridden.success).toBe(false)
    expect(s.written.patch).toBeUndefined()
    expect(s.written.migration).toBeUndefined()

    // The honest preview still applies, and it writes the stored ratio's price, not the body's.
    const applied = await s.service.applyUnitMigration("user", orgId, itemId, {
      unitMode: "collection",
      unitCollectionId: weightsCollection,
      previewToken: honest.data.previewToken,
      confirm: true,
    })
    expect(applied.success).toBe(true)
    if (!applied.success) return
    expect(applied.data.factor).toBe("1000")
    expect(applied.data.basePrices.sellingPrice).toBe("0.12")
  })

  it("keeps a per-unit price whose unit the target has and clears the rest", async () => {
    const prices: Price[] = [
      { price: { unitId: g, costPrice: null, sellingPrice: "1" }, unit: unit(g, "g") },
      { price: { unitId: kg, costPrice: null, sellingPrice: "2" }, unit: unit(kg, "kg") },
      { price: { unitId: litre, costPrice: null, sellingPrice: "3" }, unit: unit(litre, "l") },
    ]
    const res = await setup({ prices }).service.previewUnitMigration("user", orgId, itemId, {
      unitMode: "collection",
      unitCollectionId: weightsCollection,
    })
    expect(res.success).toBe(true)
    if (!res.success) return
    // g becomes the base, and a per-unit price may never name the base; litre is not in the target.
    expect(res.data.unitPrices).toEqual({ kept: [kg], cleared: [g, litre] })
  })

  it("converts the base price so the same physical quantity keeps its value", async () => {
    // 120 per kg, moved to a collection based on g: 1 kg is 1000 g, so 1 g costs 120 / 1000.
    const res = await setup({ item: item({ sellingPrice: "120", costPrice: "90" }) }).service.previewUnitMigration(
      "user",
      orgId,
      itemId,
      { unitMode: "collection", unitCollectionId: weightsCollection }
    )
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.factor).toBe("1000")
    expect(res.data.basePrices).toEqual({ costPrice: "0.09", sellingPrice: "0.12" })
    // The invariant: 1 kg at 120 is 1000 g at 0.12.
    expect(Number(res.data.basePrices.sellingPrice) * 1000).toBeCloseTo(120, 10)
  })

  it("returns the item's error when the unit does not exist", async () => {
    const service = createItemUnitMigrationService({
      repository: {
        findDetail: async () => ({ item: item(), unitPrices: [] }) as never,
        countUnitMigrationFootprint: async () => ({ stockBalances: 0, costLayers: 0 }),
      } as never,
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

describe("unit migration apply", () => {
  const target = { unitMode: "collection" as const, unitCollectionId: weightsCollection }

  const previewed = async (options: Parameters<typeof setup>[0] = {}) => {
    const s = setup(options)
    const preview = await s.service.previewUnitMigration("user", orgId, itemId, target)
    if (!preview.success) throw new Error("preview failed")
    return { ...s, token: preview.data.previewToken }
  }

  it("refuses a preview the data has moved past", async () => {
    const { service, token } = await previewed({ footprint: { stockBalances: 2, costLayers: 3 } })
    // Same token, different data: the recomputation no longer matches it.
    const moved = setup({ footprint: { stockBalances: 9, costLayers: 3 } })
    const res = await moved.service.applyUnitMigration("user", orgId, itemId, {
      ...target,
      previewToken: token,
      confirm: true,
    })
    expect(res.success).toBe(false)
    if (res.success) return
    expect(res.error).toBe("ITEM_UNIT_MIGRATION_PREVIEW_STALE")
    expect(service).toBeDefined()
  })

  it("refuses a token that has expired", async () => {
    const { token } = await previewed()
    const late = setup({ now: () => new Date("2026-12-10T10:16:00.000Z") })
    const res = await late.service.applyUnitMigration("user", orgId, itemId, {
      ...target,
      previewToken: token,
      confirm: true,
    })
    expect(res.success).toBe(false)
    if (res.success) return
    expect(res.error).toBe("ITEM_UNIT_MIGRATION_PREVIEW_STALE")
  })

  it("refuses a token whose expiry prefix was rewritten", async () => {
    const { service, token } = await previewed()
    const cut = token.lastIndexOf(".")
    const forged = `2030-01-01T00:00:00.000Z.${token.slice(cut + 1)}`
    const res = await service.applyUnitMigration("user", orgId, itemId, {
      ...target,
      previewToken: forged,
      confirm: true,
    })
    expect(res.success).toBe(false)
    if (res.success) return
    expect(res.error).toBe("ITEM_UNIT_MIGRATION_PREVIEW_STALE")
  })

  it("refuses a blocked migration and writes nothing", async () => {
    const s = setup({ hasAnyTransaction: true })
    const preview = await s.service.previewUnitMigration("user", orgId, itemId, target)
    if (!preview.success) throw new Error("preview failed")
    const res = await s.service.applyUnitMigration("user", orgId, itemId, {
      ...target,
      previewToken: preview.data.previewToken,
      confirm: true,
    })
    expect(res.success).toBe(false)
    if (res.success) return
    expect(res.error).toBe("ITEM_UNIT_MIGRATION_BLOCKED")
    expect(res.meta).toEqual({ blockers: [{ code: "BASE_UNIT_LOCKED", count: 1 }] })
    expect(s.written.patch).toBeUndefined()
    expect(s.written.migration).toBeUndefined()
  })

  it("moves the units, the prices and the audit row together", async () => {
    const prices: Price[] = [
      { price: { unitId: kg, costPrice: "80", sellingPrice: "100" }, unit: unit(kg, "kg") },
      { price: { unitId: litre, costPrice: null, sellingPrice: "5" }, unit: unit(litre, "l") },
    ]
    const s = await previewed({
      item: item({ sellingPrice: "120", costPrice: "90" }),
      prices,
      footprint: { stockBalances: 0, costLayers: 0 },
      counts: { batches: 0, transactionRows: 0 },
    })
    const res = await s.service.applyUnitMigration("user", orgId, itemId, {
      ...target,
      previewToken: s.token,
      confirm: true,
    })
    expect(res.success).toBe(true)
    if (!res.success) return

    // The money: base price per new base unit, and the per-unit row that survives keeps its value.
    expect(res.data.basePrices).toEqual({ costPrice: "0.09", sellingPrice: "0.12" })
    expect(res.data.factor).toBe("1000")
    expect(s.written.unitPrices).toEqual([{ unitId: kg, costPrice: "80", sellingPrice: "100" }])
    expect(s.written.patch).toEqual({
      unitMode: "collection",
      baseUnitId: g,
      unitCollectionId: weightsCollection,
      costPrice: "0.09",
      sellingPrice: "0.12",
    })
    expect(s.written.migration).toMatchObject({
      orgId,
      itemId,
      fromMode: "collection",
      toMode: "collection",
      fromBaseUnitId: kg,
      toBaseUnitId: g,
      fromCollectionId: collectionId,
      toCollectionId: weightsCollection,
      appliedBy: "user",
    })
    expect(s.written.logged).toEqual([
      expect.objectContaining({ action: "item.unit_migrated", resourceId: itemId }),
    ])
  })

  it("creates the one-unit collection when the target is a single unit", async () => {
    const s = setup({ item: item({ unitMode: "single", unitCollectionId: collectionId, baseUnitId: kg }) })
    const preview = await s.service.previewUnitMigration("user", orgId, itemId, {
      unitMode: "single",
      baseUnitId: kg,
    })
    if (!preview.success) throw new Error("preview failed")
    expect(preview.data.to.unitCollectionId).toBeNull()

    const res = await s.service.applyUnitMigration("user", orgId, itemId, {
      unitMode: "single",
      baseUnitId: kg,
      previewToken: preview.data.previewToken,
      confirm: true,
    })
    expect(res.success).toBe(true)
    if (!res.success) return
    // The mode switch keeps the base unit, so nothing converts and nothing changes price.
    expect(res.data.factor).toBe("1")
    expect(res.data.to.unitCollectionId).toBe("new-collection")
    expect(s.written.quantities).toEqual([])
    expect(s.written.patch).toMatchObject({ unitMode: "single", baseUnitId: kg, unitCollectionId: "new-collection" })
  })

  it("switches mode with the same base unit even though the item has transactions", async () => {
    const s = setup({
      item: item({ unitMode: "collection", baseUnitId: kg, unitCollectionId: collectionId }),
      hasAnyTransaction: true,
      footprint: { stockBalances: 4, costLayers: 6 },
    })
    const preview = await s.service.previewUnitMigration("user", orgId, itemId, {
      unitMode: "single",
      baseUnitId: kg,
    })
    if (!preview.success) throw new Error("preview failed")
    expect(preview.data.blockers).toEqual([])
    const res = await s.service.applyUnitMigration("user", orgId, itemId, {
      unitMode: "single",
      baseUnitId: kg,
      previewToken: preview.data.previewToken,
      confirm: true,
    })
    expect(res.success).toBe(true)
    if (!res.success) return
    expect(res.data.factor).toBe("1")
    expect(s.written.quantities).toEqual([])
  })

  it("requires the confirmation", async () => {
    const { service, token } = await previewed()
    const res = await service.applyUnitMigration("user", orgId, itemId, {
      ...target,
      previewToken: token,
      // @ts-expect-error confirm must be the literal true
      confirm: false,
    })
    expect(res.success).toBe(false)
    if (res.success) return
    expect(res.error).toBe("ITEM_UNIT_MIGRATION_PREVIEW_INVALID")
  })
})

describe("migration token", () => {
  const preview = {
    from: { unitMode: "collection" as const, baseUnitId: kg, unitCollectionId: collectionId },
    to: { unitMode: "collection" as const, baseUnitId: kg, unitCollectionId: collectionId },
    factor: "1",
    affected: { stockBalances: 1, costLayers: 0, batches: 0, transactionRows: 2 },
    unitPrices: { kept: [], cleared: [] },
    basePrices: { costPrice: null, sellingPrice: null },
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

  it("changes when the base price it reported changes", () => {
    const priced = { ...preview, basePrices: { costPrice: null, sellingPrice: "0.12" } }
    expect(migrationToken(itemId, priced, expiresAt)).not.toBe(migrationToken(itemId, preview, expiresAt))
  })
})
