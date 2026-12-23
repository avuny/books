import { describe, expect, it } from "vitest"
import {
  CreateItemSchema,
  ItemListItemDtoSchema,
  ItemOffsetListQuerySchema,
  UnitMigrationApplySchema,
  UnitMigrationPreviewInputSchema,
  UnitMigrationPreviewSchema,
  UpdateItemSchema,
} from "./schemas.js"

const uuid = (n: number) => `a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a0${n}`
const base = { name: "Royal Cement", categoryId: uuid(1) }

describe("CreateItemSchema", () => {
  it("unitMode, when sent, must match the unit field", () => {
    expect(CreateItemSchema.safeParse({ ...base, baseUnitId: uuid(2), unitMode: "single" }).success).toBe(true)
    expect(CreateItemSchema.safeParse({ ...base, unitCollectionId: uuid(3), unitMode: "collection" }).success).toBe(true)
    expect(CreateItemSchema.safeParse({ ...base, baseUnitId: uuid(2), unitMode: "collection" }).success).toBe(false)
    expect(CreateItemSchema.safeParse({ ...base, unitCollectionId: uuid(3), unitMode: "single" }).success).toBe(false)
  })

  it("needs exactly one of baseUnitId / unitCollectionId", () => {
    expect(CreateItemSchema.safeParse(base).success).toBe(false)
    expect(CreateItemSchema.safeParse({ ...base, baseUnitId: uuid(2) }).success).toBe(true)
    expect(CreateItemSchema.safeParse({ ...base, unitCollectionId: uuid(3) }).success).toBe(true)
    expect(
      CreateItemSchema.safeParse({ ...base, baseUnitId: uuid(2), unitCollectionId: uuid(3) }).success
    ).toBe(false)
  })
  it("applies the documented defaults", () => {
    expect(CreateItemSchema.parse({ ...base, baseUnitId: uuid(2) })).toMatchObject({
      canAssembled: false,
      isReturnable: true,
      isInventoryTracked: true,
      inventoryValuationMethod: "fifo",
      allowNegativeStock: false,
    })
  })
  it("leaves isBatchTracked unset when the request omits it, and keeps a value the request gives", () => {
    expect(CreateItemSchema.parse({ ...base, baseUnitId: uuid(2) })).not.toHaveProperty("isBatchTracked")
    expect(CreateItemSchema.parse({ ...base, baseUnitId: uuid(2), isBatchTracked: true })).toMatchObject({ isBatchTracked: true })
    expect(CreateItemSchema.parse({ ...base, baseUnitId: uuid(2), isBatchTracked: false })).toMatchObject({ isBatchTracked: false })
  })
  it("reorderPoint is a numeric(18, 6) string", () => {
    const ok = CreateItemSchema.safeParse({ ...base, baseUnitId: uuid(2), reorderPoint: "12.5" })
    const bad = CreateItemSchema.safeParse({ ...base, baseUnitId: uuid(2), reorderPoint: "1.1234567" })
    expect(ok.success).toBe(true)
    expect(bad.success).toBe(false)
  })
})

describe("item sku and barcode", () => {
  const withUnit = { ...base, baseUnitId: uuid(2) }
  it("are optional, trimmed and kept as text (leading zeros survive)", () => {
    expect(CreateItemSchema.parse(withUnit)).not.toHaveProperty("sku")
    expect(CreateItemSchema.parse({ ...withUnit, sku: "  CEM-50 ", barcode: " 0012345 " })).toMatchObject({
      sku: "CEM-50",
      barcode: "0012345",
    })
  })
  it("refuse blank values and values over the limits", () => {
    expect(CreateItemSchema.safeParse({ ...withUnit, sku: "   " }).success).toBe(false)
    expect(CreateItemSchema.safeParse({ ...withUnit, sku: "x".repeat(100) }).success).toBe(true)
    expect(CreateItemSchema.safeParse({ ...withUnit, sku: "x".repeat(101) }).success).toBe(false)
    expect(CreateItemSchema.safeParse({ ...withUnit, barcode: "1".repeat(64) }).success).toBe(true)
    expect(CreateItemSchema.safeParse({ ...withUnit, barcode: "1".repeat(65) }).success).toBe(false)
  })
  it("null clears them on update, and a sku-only update is a valid update", () => {
    expect(UpdateItemSchema.safeParse({ sku: null, barcode: null }).success).toBe(true)
    expect(UpdateItemSchema.safeParse({ sku: "A-1" }).success).toBe(true)
    expect(UpdateItemSchema.safeParse({ sku: "" }).success).toBe(false)
  })
})

describe("UpdateItemSchema", () => {
  it("needs a field and refuses both unit selectors at once", () => {
    expect(UpdateItemSchema.safeParse({}).success).toBe(false)
    expect(UpdateItemSchema.safeParse({ isActive: false }).success).toBe(true)
    expect(UpdateItemSchema.safeParse({ baseUnitId: uuid(2), unitCollectionId: uuid(3) }).success).toBe(false)
  })
})

describe("ItemOffsetListQuerySchema", () => {
  it("includes sub-categories by default and parses boolean strings", () => {
    expect(ItemOffsetListQuerySchema.parse({})).toMatchObject({ page: 1, includeSubcategories: true })
    expect(
      ItemOffsetListQuerySchema.parse({ includeSubcategories: "false", isActive: "true" })
    ).toMatchObject({ includeSubcategories: false, isActive: true })
  })

  // #992: the list can be narrowed to the items that need reordering.
  it("carries the below-reorder filter, unset unless asked for", () => {
    expect(ItemOffsetListQuerySchema.parse({}).belowReorderPoint).toBeUndefined()
    expect(ItemOffsetListQuerySchema.parse({ belowReorderPoint: "true" }).belowReorderPoint).toBe(true)
    expect(ItemOffsetListQuerySchema.parse({ belowReorderPoint: "false" }).belowReorderPoint).toBe(false)
    expect(ItemOffsetListQuerySchema.safeParse({ belowReorderPoint: "yes" }).success).toBe(false)
  })
})

describe("ItemListItemDtoSchema", () => {
  const row = {
    id: uuid(1),
    name: "Cement bag 50kg",
    sku: null,
    barcode: null,
    categoryId: uuid(2),
    categoryName: "Cement",
    baseUnit: {
      id: uuid(3),
      orgId: null,
      name: "Piece",
      nameAr: null,
      nameTranslations: {},
      symbol: "pc",
      type: "count",
      isActive: true,
      isSystem: true,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    isInventoryTracked: true,
    isBatchTracked: false,
    isExpiryTracked: false,
    isActive: true,
    availableQuantity: "0",
    reorderPoint: "50.000000",
    isBelowReorderPoint: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  }

  // #992: the row says whether it is below its own reorder point, and the answer is not optional:
  // a list row without it would leave the web layer deciding, which is how #991 drifted.
  it("carries the reorder point and the below-reorder answer", () => {
    const parsed = ItemListItemDtoSchema.parse(row)
    expect(parsed.reorderPoint).toBe("50.000000")
    expect(parsed.isBelowReorderPoint).toBe(true)
  })

  it("accepts an item with no reorder point at all", () => {
    const parsed = ItemListItemDtoSchema.parse({
      ...row,
      reorderPoint: null,
      isBelowReorderPoint: false,
    })
    expect(parsed.reorderPoint).toBeNull()
    expect(parsed.isBelowReorderPoint).toBe(false)
  })

  it("refuses a row that does not say whether it is below", () => {
    const withoutAnswer: Record<string, unknown> = { ...row }
    delete withoutAnswer.isBelowReorderPoint
    expect(ItemListItemDtoSchema.safeParse(withoutAnswer).success).toBe(false)
  })
})

describe("unit migration schemas", () => {
  it("a preview target needs exactly one of baseUnitId / unitCollectionId, matching unitMode", () => {
    expect(UnitMigrationPreviewInputSchema.safeParse({ unitMode: "single", baseUnitId: uuid(2) }).success).toBe(true)
    expect(UnitMigrationPreviewInputSchema.safeParse({ unitMode: "collection", unitCollectionId: uuid(3) }).success).toBe(true)
    expect(UnitMigrationPreviewInputSchema.safeParse({ unitMode: "single" }).success).toBe(false)
    expect(
      UnitMigrationPreviewInputSchema.safeParse({ unitMode: "single", baseUnitId: uuid(2), unitCollectionId: uuid(3) })
        .success
    ).toBe(false)
    expect(
      UnitMigrationPreviewInputSchema.safeParse({ unitMode: "collection", baseUnitId: uuid(2) }).success
    ).toBe(false)
  })

  it("the apply needs the token and an explicit confirm", () => {
    const target = { unitMode: "single" as const, baseUnitId: uuid(2) }
    expect(UnitMigrationApplySchema.safeParse({ ...target, previewToken: "t", confirm: true }).success).toBe(true)
    expect(UnitMigrationApplySchema.safeParse({ ...target, previewToken: "t" }).success).toBe(false)
    expect(UnitMigrationApplySchema.safeParse({ ...target, previewToken: "t", confirm: false }).success).toBe(false)
    expect(UnitMigrationApplySchema.safeParse({ ...target, confirm: true }).success).toBe(false)
  })

  it("a preview carries both sides, the affected counts and its blockers", () => {
    const side = { unitMode: "collection" as const, baseUnitId: uuid(2), unitCollectionId: uuid(3) }
    const parsed = UnitMigrationPreviewSchema.parse({
      from: side,
      to: side,
      factor: "1",
      affected: { stockBalances: 2, costLayers: 2, batches: 0, transactionRows: 1 },
      unitPrices: { kept: [], cleared: [uuid(4)] },
      basePrices: { costPrice: "12.5", sellingPrice: null },
      blockers: [{ code: "BASE_UNIT_LOCKED", count: 1 }],
      previewToken: "abc",
      expiresAt: "2026-12-10T00:00:00.000Z",
    })
    expect(parsed.blockers[0]).toEqual({ code: "BASE_UNIT_LOCKED", count: 1 })
    expect(parsed.affected.transactionRows).toBe(1)
  })

  it("refuses a blocker code nobody defined", () => {
    const side = { unitMode: "single" as const, baseUnitId: uuid(2), unitCollectionId: uuid(3) }
    expect(
      UnitMigrationPreviewSchema.safeParse({
        from: side,
        to: side,
        factor: "1",
        affected: { stockBalances: 0, costLayers: 0, batches: 0, transactionRows: 0 },
        unitPrices: { kept: [], cleared: [] },
        basePrices: { costPrice: null, sellingPrice: null },
        blockers: [{ code: "SOMETHING_ELSE", count: 1 }],
        previewToken: "abc",
        expiresAt: "2026-12-10T00:00:00.000Z",
      }).success
    ).toBe(false)
  })
})
