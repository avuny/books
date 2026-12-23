import { describe, expect, it } from "vitest"

import type { ItemUnit } from "@avuny/contracts"

import { buildItemUnitOptions } from "./item-unit-options"

const unit = (over: Partial<ItemUnit>): ItemUnit => ({
  unitId: "u1",
  name: "Piece",
  symbol: "pc",
  factor: "1.000000",
  isBase: true,
  source: "base",
  derivedFrom: null,
  inverse: false,
  sellingPrice: null,
  ...over,
})

describe("buildItemUnitOptions", () => {
  it("marks global units, keeps base/collection labels plain, maps factor and price defaults", () => {
    const result = buildItemUnitOptions(
      [
        unit({ sellingPrice: "10.000000" }),
        unit({
          unitId: "u2",
          name: "Dozen",
          symbol: "dz",
          factor: "12.000000",
          isBase: false,
          source: "global",
          derivedFrom: { fromUnitId: "u1", toUnitId: "u2" },
          sellingPrice: "120.000000",
        }),
      ],
      "via global rule"
    )
    expect(result.baseUnitId).toBe("u1")
    expect(result.options).toEqual([
      { value: "u1", label: "Piece (pc)" },
      { value: "u2", label: "Dozen (dz) — via global rule" },
    ])
    expect(result.factorByUnit).toEqual({ u1: "1", u2: "12" })
    expect(result.sellingPriceByUnit).toEqual({ u1: "10", u2: "120" })
    expect(result.sourceByUnit).toEqual({ u1: "base", u2: "global" })
  })

  it("uses the caller's localized marker (Arabic) and omits unpriced units", () => {
    const result = buildItemUnitOptions(
      [
        unit({ name: "كيلوغرام", symbol: "كجم", factor: "1" }),
        unit({
          unitId: "u2",
          name: "غرام",
          symbol: "غ",
          factor: "0.001000",
          isBase: false,
          source: "global",
          inverse: true,
        }),
        unit({
          unitId: "u3",
          name: "طن",
          symbol: "طن",
          factor: "1000",
          isBase: false,
          source: "collection",
          sellingPrice: "5000.500000",
        }),
      ],
      "حسب قاعدة تحويل عامة"
    )
    expect(result.options[1]?.label).toBe("غرام (غ) — حسب قاعدة تحويل عامة")
    expect(result.options[2]?.label).toBe("طن (طن)")
    expect(result.factorByUnit.u2).toBe("0.001")
    expect(result.sellingPriceByUnit).toEqual({ u3: "5000.5" })
  })

  it("omits the marker when the caller passes no label", () => {
    const result = buildItemUnitOptions(
      [
        unit({
          unitId: "u2",
          name: "Dozen",
          symbol: "dz",
          isBase: false,
          source: "global",
        }),
      ],
      ""
    )
    expect(result.options[0]?.label).toBe("Dozen (dz)")
  })

  it("handles an empty lookup without inventing a base unit", () => {
    expect(buildItemUnitOptions([], "via global rule")).toEqual({
      baseUnitId: "",
      options: [],
      factorByUnit: {},
      sellingPriceByUnit: {},
      sourceByUnit: {},
    })
  })
})
