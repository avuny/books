import { describe, expect, it } from "vitest"
import { unitConversionsDescriptor as d } from "./unit-conversions.js"

const from = "11111111-1111-4111-8111-111111111111"
const to = "22222222-2222-4222-8222-222222222222"

describe("unit conversions descriptor", () => {
  it("accepts a valid row once the units are resolved to ids", () => {
    expect(d.validate({ fromUnitId: from, toUnitId: to, factor: "1000" }).ok).toBe(true)
  })
  it("reports a missing unit and a bad factor as field issues", () => {
    expect(d.validate({ toUnitId: to, factor: "1000" }).ok).toBe(false)
    expect(d.validate({ fromUnitId: from, toUnitId: to, factor: "0" }).ok).toBe(false)
  })
  it("validates a mapped row that still carries the units as symbols", () => {
    // The importer validates the mapped row before the writer sees it, so the rename has to happen
    // inside the validator too — this is the shape that arrives from the file.
    expect(d.validate({ fromUnit: "kg", toUnit: "g", factor: "1000" }).ok).toBe(true)
  })
  it("renames the resolved reference cells onto the create input", () => {
    const out = d.prepare!({ fromUnit: from, toUnit: to, factor: "1000" })
    expect(out).toEqual({ fromUnitId: from, toUnitId: to, factor: "1000" })
  })
  it("keys the pair case-insensitively so kg|g and KG|G are one rule", () => {
    expect(d.keyOf({ fromUnit: " KG ", toUnit: "G" })).toBe("kg|g")
  })
  it("carries the pair as the natural key and both units as references", () => {
    expect(d.naturalKey).toEqual(["fromUnit", "toUnit"])
    expect(d.references).toEqual([
      { field: "fromUnit", entity: "unit" },
      { field: "toUnit", entity: "unit" },
    ])
  })
})
