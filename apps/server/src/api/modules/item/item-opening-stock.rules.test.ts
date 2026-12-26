import { describe, expect, it } from "vitest"
import { checkOpeningStock, normalizeOpeningStock } from "./item-opening-stock.rules.js"

const line = (o: Record<string, unknown> = {}) => ({
  locationId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  quantity: "5",
  ...o,
})
const base = { isInventoryTracked: true, isBatchTracked: true, isExpiryTracked: false }

describe("checkOpeningStock", () => {
  it("accepts an item with no opening stock", () => {
    expect(checkOpeningStock({ ...base, openingStock: undefined })).toBeNull()
  })

  it("needs an inventory-tracked item", () => {
    expect(
      checkOpeningStock({ isInventoryTracked: false, isBatchTracked: false, isExpiryTracked: false, openingStock: { lines: [line()] } })
    ).toMatchObject({ error: "ITEM_OPENING_STOCK_NOT_TRACKED" })
  })

  it("accepts opening stock with quantity and location for non-expiry item", () => {
    expect(
      checkOpeningStock({ ...base, openingStock: { lines: [line()] } })
    ).toBeNull()
  })

  it("requires a manufacture date on each line if expiry tracked", () => {
    expect(
      checkOpeningStock({
        ...base,
        isExpiryTracked: true,
        openingStock: { lines: [line({ manufacturedOn: "2026-01-01" }), line()] },
      })
    ).toMatchObject({ error: "ITEM_EXPIRY_DATE_REQUIRED" })

    expect(
      checkOpeningStock({
        ...base,
        isExpiryTracked: true,
        openingStock: { lines: [line({ manufacturedOn: "2026-01-01" })] },
      })
    ).toBeNull()
  })
})

describe("normalizeOpeningStock line value (#2094)", () => {
  const units = { baseUnitId: "u-base", factors: new Map<string, string>() }
  const opening = { lines: [{ locationId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11", quantity: "10", cost: "10.00", unitId: null, postedAt: null }] }
  const value = (currency: string) => {
    const r = normalizeOpeningStock(opening as never, units, "2026-12-24T00:00:00.000Z", currency)
    if (!r.ok) throw new Error("expected ok")
    return r.lines[0]!.valueMinor
  }

  it("writes the value in the currency's minor units, not whole units", () => {
    // 10 x 10.00 = 100.00 -> 10000 minor at 2 decimals. The exponent-0 bug stored 100.
    expect(value("USD")).toBe(10_000n)
    expect(value("EGP")).toBe(10_000n)
  })

  it("follows the currency, so a zero-decimal and a three-decimal currency are not forced to 2", () => {
    expect(value("JPY")).toBe(100n)
    expect(value("KWD")).toBe(100_000n)
  })
})
