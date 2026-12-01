import { describe, expect, it } from "vitest"
import { MappingDefinitionSchema } from "@avuny/contracts"
import { itemsDescriptor } from "./items.js"
import { pickMatch } from "../match-keys.js"
import { validateRow } from "../import-validate.js"
import { buildReferenceIndex } from "../reference-resolve.js"

const CAT = "11111111-1111-4111-8111-111111111111"
const UNIT = "22222222-2222-4222-8222-222222222222"
const headers = ["name", "sku", "barcode", "category", "unit"]
const mapping = MappingDefinitionSchema.parse({
  version: 1,
  entity: "item",
  source: {},
  format: {},
  rules: [
    { target: "name", from: { column: "name" }, steps: [], onEmpty: "error" },
    { target: "sku", from: { column: "sku" }, steps: [], onEmpty: "ignore" },
    { target: "barcode", from: { column: "barcode" }, steps: [], onEmpty: "ignore" },
    { target: "categoryId", from: { column: "category" }, steps: [], onEmpty: "error" },
    { target: "baseUnitId", from: { column: "unit" }, steps: [], onEmpty: "error" },
  ],
})
const referenceIndexes = {
  item_category: buildReferenceIndex({ records: [{ id: CAT, name: "Drinks" }] }),
  unit: buildReferenceIndex({ records: [{ id: UNIT, key: "pcs", name: "Piece" }] }),
}
const ids = new Map([
  ["sku:a-1", "item-a"],
  ["barcode:0012", "item-b"],
  ["name:cola", "item-c"],
])
const base = { descriptor: itemsDescriptor, mapping, headers, mode: "UPSERT" as const, seenKeys: new Set<string>(), existingKeys: new Set(ids.keys()), referenceIndexes, matchIds: ids }
const run = (cells: string[], over = {}) => validateRow({ ...base, cells, ...over })

describe("pickMatch", () => {
  it("sku wins over name, barcode conflicts block, name is the fallback", () => {
    expect(pickMatch(["sku:a-1", "name:cola"], ids)).toMatchObject({ kind: "one", id: "item-a", by: "sku" })
    expect(pickMatch(["sku:a-1", "barcode:0012"], ids)).toMatchObject({ kind: "conflict" })
    expect(pickMatch(["name:cola"], ids)).toMatchObject({ kind: "one", id: "item-c", by: "name" })
    expect(pickMatch(["sku:zzz", "name:nothing"], ids)).toEqual({ kind: "none" })
  })
})

describe("items descriptor", () => {
  it("match keys are lower case sku, exact barcode (leading zeros kept), lower case name", () => {
    expect(itemsDescriptor.matchKeys!({ sku: " A-1 ", barcode: " 0012 ", name: "Cola" })).toEqual(["sku:a-1", "barcode:0012", "name:cola"])
    expect(itemsDescriptor.keyOf({ name: "Cola" })).toBe("name:cola")
  })
  it("creates a new item and resolves category and unit by name", () => {
    const r = run(["Fanta", "F-1", "999", "drinks", "piece"])
    expect(r.action).toBe("CREATE")
    expect(r.input).toMatchObject({ categoryId: CAT, baseUnitId: UNIT })
  })
  it("updates by sku even when the name is new", () => {
    expect(run(["Cola Zero", "A-1", "", "Drinks", "pcs"]).action).toBe("UPDATE")
  })
  it("blocks when sku and barcode point at different items", () => {
    const r = run(["X", "A-1", "0012", "Drinks", "pcs"])
    expect(r.action).toBe("REJECT")
    expect(r.issues.map((i) => i.code)).toContain("IMPORT_MATCH_CONFLICT")
  })
  it("rejects an unknown category", () => {
    const r = run(["Fanta", "", "", "Nope", "pcs"])
    expect(r.issues[0]).toMatchObject({ code: "IMPORT_REF_MISSING", field: "categoryId" })
  })
  it("create-only refuses an existing sku", () => {
    expect(run(["Cola Zero", "A-1", "", "Drinks", "pcs"], { mode: "CREATE_ONLY" }).issues.map((i) => i.code)).toContain("IMPORT_DUPLICATE_EXISTING")
  })
})

import { hasOpeningStock, prepareItem } from "./items.js"

describe("item opening stock columns", () => {
  const base = { name: "Pen", categoryId: "00000000-0000-4000-8000-000000000001", baseUnitId: "00000000-0000-4000-8000-000000000002" }
  const loc = "00000000-0000-4000-8000-000000000003"
  it("maps flat columns to one opening stock line", () => {
    const p = prepareItem({ ...base, openingLocationId: loc, openingQuantity: "5", openingCost: "2.5", openingPostedAt: "2026-01-01" })
    expect(p.openingStock).toEqual({ postedAt: "2026-01-01", lines: [{ locationId: loc, quantity: "5", cost: "2.5" }] })
    expect("openingCost" in p).toBe(false)
  })
  it("never defaults a blank cost to zero", () => {
    const r = itemsDescriptor.validate({ ...base, openingLocationId: loc, openingQuantity: "5", openingCost: "" })
    expect(r.ok).toBe(false)
    expect(!r.ok && r.issues.map((i) => i.field)).toContain("openingCost")
  })
  it("accepts an explicit zero cost and rows without opening stock", () => {
    expect(itemsDescriptor.validate({ ...base, openingLocationId: loc, openingQuantity: "5", openingCost: "0" }).ok).toBe(true)
    expect(itemsDescriptor.validate(base).ok).toBe(true)
    expect(hasOpeningStock(base)).toBe(false)
  })
  it("needs a location and quantity", () => {
    expect(itemsDescriptor.validate({ ...base, openingCost: "1" }).ok).toBe(false)
  })
})
