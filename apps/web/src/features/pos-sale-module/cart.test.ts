import { describe, expect, it } from "vitest"
import {
  addToCart,
  buildPosSale,
  cartTotals,
  formatMinor,
  lineGross,
  parseMoney,
  parseQty,
  canAddStock,
  stockLevel,
  unitSellingPrice,
  type CartLine,
} from "./cart"

const line = (over: Partial<CartLine> = {}): CartLine => ({
  key: "a",
  itemId: "i1",
  name: "Tea",
  unitId: "u1",
  unitLabel: "Box",
  qty: "2",
  price: "12.50",
  discount: "0",
  ...over,
})

describe("pos cart", () => {
  it("parses quantities and money without floats", () => {
    expect(parseQty("2.5")).toBe(2500000n)
    expect(parseQty("0")).toBeNull()
    expect(parseQty("1.1234567")).toBeNull()
    expect(parseQty("-1")).toBeNull()
    expect(parseMoney("12.5", 2)).toBe(1250n)
    expect(parseMoney("1,200", 2)).toBe(120000n)
    expect(parseMoney("12.505", 2)).toBeNull()
    expect(parseMoney("12", 0)).toBe(12n)
  })

  it("rounds quantity x price half up", () => {
    expect(lineGross(1500000n, 333n)).toBe(500n) // 499.5
    expect(lineGross(2000000n, 1250n)).toBe(2500n)
  })

  it("totals a cart and flags invalid lines", () => {
    const t = cartTotals(
      [
        line(),
        line({ key: "b", itemId: "i2", qty: "1", price: "10", discount: "2" }),
      ],
      2
    )
    expect(t).toEqual({
      subtotal: 3500n,
      discount: 200n,
      total: 3300n,
      valid: true,
    })
    expect(cartTotals([line({ qty: "x" })], 2).valid).toBe(false)
    expect(cartTotals([line({ discount: "999" })], 2).valid).toBe(false)
    expect(cartTotals([], 2).valid).toBe(false)
  })

  it("merges the same item and unit by adding one", () => {
    const merged = addToCart([line({ qty: "2" })], line({ key: "z" }))
    expect(merged).toHaveLength(1)
    expect(merged[0]!.qty).toBe("3")
    expect(addToCart([line({ qty: "1.5" })], line({ key: "z" }))[0]!.qty).toBe(
      "2.5"
    )
    expect(addToCart([line()], line({ key: "y", unitId: "u2" }))).toHaveLength(
      2
    )
  })

  it("builds the request body in minor units", () => {
    const body = buildPosSale({
      lines: [line()],
      digits: 2,
      locationId: "loc",
      customerId: null,
      method: "CARD",
      idempotencyKey: "k-123456789",
    })
    expect(body).toEqual({
      idempotencyKey: "k-123456789",
      customerId: null,
      paymentMethod: "CARD",
      paymentAccountId: null,
      lines: [
        {
          itemId: "i1",
          quantity: "2",
          unitId: "u1",
          locationId: "loc",
          unitPrice: "1250",
          discountAmount: "0",
          taxRateBps: 0,
        },
      ],
    })
    expect(
      buildPosSale({
        lines: [],
        digits: 2,
        locationId: "loc",
        customerId: null,
        method: "CASH",
        idempotencyKey: "k",
      })
    ).toBeNull()
    expect(
      buildPosSale({
        lines: [line({ qty: "" })],
        digits: 2,
        locationId: "loc",
        customerId: null,
        method: "CASH",
        idempotencyKey: "k",
      })
    ).toBeNull()
    expect(
      buildPosSale({
        lines: [line()],
        digits: 2,
        locationId: "",
        customerId: null,
        method: "CASH",
        idempotencyKey: "k",
      })
    ).toBeNull()
  })

  it("formats minor units", () => {
    expect(formatMinor(12550n, 2, "en")).toBe("125.50")
    expect(formatMinor("5", 2, "en")).toBe("0.05")
    expect(formatMinor(-1200n, 2, "en")).toBe("-12.00")
    expect(formatMinor(1234500n, 0, "en")).toBe("1,234,500")
  })
})

describe("unit price and stock level", () => {
  const base = { factor: "1", isBase: true, sellingPrice: null }
  it("uses the item price for the base unit", () => {
    expect(unitSellingPrice("12.5000", base, 2)).toBe("12.5")
    expect(unitSellingPrice(null, base, 2)).toBeNull()
  })
  it("falls back to a stored base row for the base unit, item column first (bug #995)", () => {
    const withRow = { factor: "1", isBase: true, sellingPrice: "0.120000" }
    expect(unitSellingPrice(null, withRow, 2)).toBe("0.12")
    expect(unitSellingPrice("5", withRow, 2)).toBe("5")
  })
  it("prefers the unit's own price", () => {
    expect(
      unitSellingPrice(
        "2.00",
        { factor: "12", isBase: false, sellingPrice: "22.0000" },
        2
      )
    ).toBe("22")
  })
  it("falls back to base price times factor, rounded to the currency digits", () => {
    expect(
      unitSellingPrice(
        "2.50",
        { factor: "12", isBase: false, sellingPrice: null },
        2
      )
    ).toBe("30")
    expect(
      unitSellingPrice(
        "0.335",
        { factor: "3", isBase: false, sellingPrice: null },
        2
      )
    ).toBe("1.01")
    expect(
      unitSellingPrice(
        "10",
        { factor: "0.5", isBase: false, sellingPrice: null },
        0
      )
    ).toBe("5")
    expect(
      unitSellingPrice(
        null,
        { factor: "12", isBase: false, sellingPrice: null },
        2
      )
    ).toBeNull()
  })
  it("flags low and out of stock", () => {
    expect(stockLevel("0", true)).toBe("out")
    expect(stockLevel("-2", true)).toBe("out")
    expect(stockLevel("5", true)).toBe("low")
    expect(stockLevel("6", true)).toBe("ok")
    expect(stockLevel("0", false)).toBe("ok")
    expect(stockLevel(null, true)).toBe("ok")
  })
  it("refuses to add a tracked item with no available stock (bug #1577)", () => {
    expect(canAddStock("0", true)).toBe(false)
    expect(canAddStock("-2", true)).toBe(false)
    expect(canAddStock("0.0000", true)).toBe(false)
    expect(canAddStock("1", true)).toBe(true)
    expect(canAddStock("5", true)).toBe(true)
    expect(canAddStock("0", false)).toBe(true)
    expect(canAddStock(null, true)).toBe(true)
  })
})
