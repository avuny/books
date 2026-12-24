import { describe, expect, it } from "vitest"

import { buildItemUnits } from "./item-units.rules.js"

const kg = { id: "u-kg", name: "Kilogram", symbol: "kg" }
const g = { id: "u-g", name: "Gram", symbol: "g" }
const box = { id: "u-box", name: "Box", symbol: "box" }

describe("item units lookup (#568)", () => {
  it("always answers with the base unit, and nothing else for a bare item", () => {
    const units = buildItemUnits({ baseUnit: kg, baseSellingPrice: null, unitMode: "single", collectionUnits: null, globalConversions: [] })
    expect(units).toHaveLength(1)
    expect(units[0]).toMatchObject({ unitId: "u-kg", factor: "1", isBase: true, source: "base", derivedFrom: null })
  })

  it("a collection item offers its collection units and ignores global rules", () => {
    const units = buildItemUnits({
      baseUnit: kg,
      baseSellingPrice: null,
      unitMode: "collection",
      collectionUnits: [
        { unit: kg, factor: "1" },
        { unit: box, factor: "12" },
      ],
      globalConversions: [
        { fromUnitId: "u-kg", toUnitId: "u-g", factor: "1000", fromUnit: kg, toUnit: g },
      ],
    })
    expect(units.map((u) => [u.unitId, u.factor, u.source])).toEqual([
      ["u-kg", "1", "base"],
      ["u-box", "12", "collection"],
    ])
  })

  it("a single-unit item gets the units a global rule connects to its base unit", () => {
    const units = buildItemUnits({
      baseUnit: kg,
      baseSellingPrice: null,
      unitMode: "single",
      collectionUnits: null,
      globalConversions: [
        { fromUnitId: "u-kg", toUnitId: "u-g", factor: "1000", fromUnit: kg, toUnit: g },
      ],
    })
    expect(units).toHaveLength(2)
    expect(units[1]).toMatchObject({
      unitId: "u-g",
      name: "Gram",
      factor: "0.001",
      source: "global",
      inverse: true,
      derivedFrom: { fromUnitId: "u-kg", toUnitId: "u-g" },
    })
  })

  it("a rule that runs the other way is offered as the inverse, with its provenance", () => {
    const units = buildItemUnits({
      baseUnit: kg,
      baseSellingPrice: null,
      unitMode: "single",
      collectionUnits: null,
      globalConversions: [
        { fromUnitId: "u-g", toUnitId: "u-kg", factor: "0.001", fromUnit: g, toUnit: kg },
      ],
    })
    expect(units[1]).toMatchObject({
      unitId: "u-g",
      factor: "0.001",
      inverse: false,
      derivedFrom: { fromUnitId: "u-g", toUnitId: "u-kg" },
    })
  })

  it("a unit reachable in both directions keeps the rule that starts at the base unit", () => {
    const units = buildItemUnits({
      baseUnit: kg,
      baseSellingPrice: null,
      unitMode: "single",
      collectionUnits: null,
      globalConversions: [
        { fromUnitId: "u-kg", toUnitId: "u-g", factor: "1000", fromUnit: kg, toUnit: g },
        { fromUnitId: "u-g", toUnitId: "u-kg", factor: "0.001", fromUnit: g, toUnit: kg },
      ],
    })
    expect(units).toHaveLength(2)
    expect(units[1]).toMatchObject({ unitId: "u-g", factor: "0.001", inverse: true })
  })

  it("never lists a unit twice and never lists the base unit as a conversion", () => {
    const units = buildItemUnits({
      baseUnit: kg,
      baseSellingPrice: null,
      unitMode: "single",
      collectionUnits: null,
      globalConversions: [
        { fromUnitId: "u-kg", toUnitId: "u-g", factor: "1000", fromUnit: kg, toUnit: g },
        { fromUnitId: "u-kg", toUnitId: "u-g", factor: "1000", fromUnit: kg, toUnit: g },
      ],
    })
    expect(units.map((u) => u.unitId)).toEqual(["u-kg", "u-g"])
  })

  it("a global entry's price default is base price x factor, returned by the lookup", () => {
    const units = buildItemUnits({
      baseUnit: kg,
      baseSellingPrice: "10",
      unitMode: "single",
      collectionUnits: null,
      globalConversions: [
        { fromUnitId: "u-kg", toUnitId: "u-g", factor: "1000", fromUnit: kg, toUnit: g },
        { fromUnitId: "u-box", toUnitId: "u-kg", factor: "12", fromUnit: box, toUnit: kg },
      ],
    })
    expect(units[0]).toMatchObject({ unitId: "u-kg", sellingPrice: "10" })
    // 1 g is 0.001 kg, so its default is 10 x 0.001; 1 box is 12 kg, so 10 x 12.
    expect(units.find((u) => u.unitId === "u-g")).toMatchObject({ factor: "0.001", sellingPrice: "0.01" })
    expect(units.find((u) => u.unitId === "u-box")).toMatchObject({ factor: "12", sellingPrice: "120" })
  })

  it("no base price means no price default, never a silent zero", () => {
    const units = buildItemUnits({
      baseUnit: kg,
      baseSellingPrice: null,
      unitMode: "single",
      collectionUnits: null,
      globalConversions: [
        { fromUnitId: "u-kg", toUnitId: "u-g", factor: "1000", fromUnit: kg, toUnit: g },
      ],
    })
    expect(units.map((u) => u.sellingPrice)).toEqual([null, null])
  })

  it("answers with canonical factors, not the stored column scale", () => {
    // numeric columns hand factors back at full scale ("12.000000000000"); the lookup
    // must not leak that scale to a client snapshotting the factor.
    const collection = buildItemUnits({
      baseUnit: kg,
      baseSellingPrice: null,
      unitMode: "collection",
      collectionUnits: [
        { unit: kg, factor: "1.000000000000" },
        { unit: box, factor: "24.000000000000" },
      ],
      globalConversions: [],
    })
    expect(collection.map((u) => u.factor)).toEqual(["1", "24"])
    const single = buildItemUnits({
      baseUnit: kg,
      baseSellingPrice: null,
      unitMode: "single",
      collectionUnits: null,
      globalConversions: [
        { fromUnitId: "u-box", toUnitId: "u-kg", factor: "12.000000000000", fromUnit: box, toUnit: kg },
      ],
    })
    expect(single[1]).toMatchObject({ unitId: "u-box", factor: "12" })
  })

  it("collection entries carry their stored price, or null when none is set", () => {
    const units = buildItemUnits({
      baseUnit: kg,
      baseSellingPrice: "10",
      unitMode: "collection",
      collectionUnits: [
        { unit: kg, factor: "1" },
        { unit: box, factor: "12", sellingPrice: "115" },
        { unit: g, factor: "0.001" },
      ],
      globalConversions: [],
    })
    expect(units.map((u) => [u.unitId, u.sellingPrice])).toEqual([
      ["u-kg", "10"],
      ["u-box", "115"],
      ["u-g", null],
    ])
  })
})
