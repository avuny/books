import { describe, expect, it } from "vitest"
import { CreateItemSchema, ItemOffsetListQuerySchema, UpdateItemSchema } from "./schemas.js"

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
})
