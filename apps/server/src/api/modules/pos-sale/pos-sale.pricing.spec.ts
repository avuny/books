import { describe, expect, it } from "vitest"
import {
  currencyDigits,
  globalUnitFactor,
  majorToMinor,
  pricePosLine,
  resolveUnitPriceMinor,
  type PosPricingContext,
  type PosPricingItem,
} from "./pos-sale.pricing.js"

const ITEM: PosPricingItem = { id: "item-1", sellingPrice: "20", baseUnitId: "unit-base", unitCollectionId: "coll-1", unitMode: "single" }

const ctx = (over: Partial<PosPricingContext> = {}): PosPricingContext => ({
  digits: 2,
  items: new Map([[ITEM.id, ITEM]]),
  unitSellingPrices: new Map(),
  unitFactors: new Map(),
  ...over,
})

const line = (over: Partial<Parameters<typeof pricePosLine>[0]> = {}) => ({
  itemId: ITEM.id,
  unitId: "unit-base",
  unitPrice: "2000",
  discountAmount: "0",
  taxRateBps: 0,
  ...over,
})

describe("currencyDigits", () => {
  it("reads the places from Intl and falls back to 2", () => {
    expect(currencyDigits("USD")).toBe(2)
    expect(currencyDigits("EGP")).toBe(2)
    expect(currencyDigits("JPY")).toBe(0)
    expect(currencyDigits("KWD")).toBe(3)
    expect(currencyDigits("NOPE")).toBe(2)
  })
})

describe("majorToMinor", () => {
  it("converts, pads and rounds half up", () => {
    expect(majorToMinor("20", 2)).toBe("2000")
    expect(majorToMinor("12.5", 2)).toBe("1250")
    expect(majorToMinor("0.001", 2)).toBe("0")
    expect(majorToMinor("0.005", 2)).toBe("1")
    expect(majorToMinor("10.999", 2)).toBe("1100")
    expect(majorToMinor("7", 0)).toBe("7")
    expect(majorToMinor("abc", 2)).toBeNull()
  })
})

describe("resolveUnitPriceMinor", () => {
  it("prices the base unit from items.selling_price", () => {
    expect(resolveUnitPriceMinor(ITEM, "unit-base", ctx())).toBe("2000")
  })

  it("prices another unit from its own item_unit_prices row", () => {
    const c = ctx({ unitSellingPrices: new Map([["item-1:unit-pack", "110"]]) })
    expect(resolveUnitPriceMinor(ITEM, "unit-pack", c)).toBe("11000")
  })

  it("falls back to base price times the unit factor, rounded half up to the currency digits", () => {
    const c = ctx({ unitFactors: new Map([["coll-1:unit-half", "0.5"]]) })
    expect(resolveUnitPriceMinor(ITEM, "unit-half", c)).toBe("1000")
    const odd: PosPricingItem = { ...ITEM, sellingPrice: "9.99" }
    const c2 = ctx({ items: new Map([[odd.id, odd]]), unitFactors: new Map([["coll-1:unit-third", "0.333333"]]) })
    // 9.99 x 0.333333 = 3.329966... -> 333 minor
    expect(resolveUnitPriceMinor(odd, "unit-third", c2)).toBe("333")
  })

  it("returns null when there is no price to resolve", () => {
    const priceless: PosPricingItem = { ...ITEM, id: "item-2", sellingPrice: null }
    expect(resolveUnitPriceMinor(priceless, "unit-base", ctx({ items: new Map([["item-2", priceless]]) }))).toBeNull()
    // another unit with no own row and no factor
    expect(resolveUnitPriceMinor(ITEM, "unit-x", ctx())).toBeNull()
  })
})

describe("pricePosLine", () => {
  it("accepts a line whose client price equals the server price and zeroes discount and tax", () => {
    expect(pricePosLine(line(), ctx())).toEqual({ ok: true, unitPrice: "2000", discountAmount: "0", taxRateBps: 0 })
  })

  it("treats leading zeros as the same amount", () => {
    expect(pricePosLine(line({ unitPrice: "002000" }), ctx())).toMatchObject({ ok: true })
  })

  it("rejects a client price above or below the stored price", () => {
    expect(pricePosLine(line({ unitPrice: "1900" }), ctx())).toEqual({ ok: false, code: "POS_SALE_PRICE_MISMATCH" })
    expect(pricePosLine(line({ unitPrice: "2100" }), ctx())).toEqual({ ok: false, code: "POS_SALE_PRICE_MISMATCH" })
  })

  it("rejects a free-form discount until the rule source exists", () => {
    expect(pricePosLine(line({ discountAmount: "100" }), ctx())).toEqual({ ok: false, code: "POS_SALE_DISCOUNT_BLOCKED" })
  })

  it("rejects a non-zero client tax rate until POS tax is configured", () => {
    expect(pricePosLine(line({ taxRateBps: 1400 }), ctx())).toEqual({ ok: false, code: "POS_SALE_TAX_NOT_CONFIGURED" })
  })

  it("rejects an item with no resolvable price with a setup error", () => {
    expect(pricePosLine(line({ itemId: "item-missing" }), ctx())).toEqual({ ok: false, code: "POS_SALE_PRICE_NOT_FOUND" })
    const priceless: PosPricingItem = { ...ITEM, sellingPrice: null }
    const c = ctx({ items: new Map([[ITEM.id, priceless]]) })
    expect(pricePosLine(line(), c)).toEqual({ ok: false, code: "POS_SALE_PRICE_NOT_FOUND" })
  })

  it("honours the organization currency places", () => {
    const c = ctx({ digits: 3 })
    expect(pricePosLine(line({ unitPrice: "20000" }), c)).toMatchObject({ ok: true })
    expect(pricePosLine(line({ unitPrice: "2000" }), c)).toEqual({ ok: false, code: "POS_SALE_PRICE_MISMATCH" })
  })

  describe("global unit factors (#568)", () => {
    it("inverts a rule that runs from the base unit", () => {
      const rules = new Map([["unit-base:unit-box", "0.001"]])
      expect(globalUnitFactor(rules, "unit-base", "unit-box")).toBe("1000")
    })

    it("takes a rule that runs towards the base unit as it stands", () => {
      const rules = new Map([["unit-box:unit-base", "1000"]])
      expect(globalUnitFactor(rules, "unit-base", "unit-box")).toBe("1000")
    })

    it("answers null when no rule connects the two units", () => {
      expect(globalUnitFactor(new Map(), "unit-base", "unit-box")).toBeNull()
      expect(globalUnitFactor(new Map([["unit-base:unit-other", "5"]]), "unit-base", "unit-box")).toBeNull()
    })
  })
})
