import { describe, expect, it } from "vitest"

import {
  diffPrices,
  formatAmountMinor,
  hasPriceChanges,
  parseAmountMinor,
  priceKey,
  toPriceMap,
  withPrice,
} from "./plan-prices"

describe("plan price helpers", () => {
  it("keys a row by upper-cased currency and interval", () => {
    expect(priceKey({ currency: "egp", interval: "monthly" })).toBe(
      "EGP:monthly"
    )
    expect(
      toPriceMap([{ currency: "egp", interval: "yearly", amountMinor: 1 }])
    ).toEqual({
      "EGP:yearly": { currency: "EGP", interval: "yearly", amountMinor: 1 },
    })
  })

  it("diffs a changed amount, a new row and a removed row", () => {
    const saved = toPriceMap([
      { currency: "EGP", interval: "monthly", amountMinor: 10000 },
      { currency: "EGP", interval: "yearly", amountMinor: 100000 },
    ])
    const edited = withPrice(
      withPrice(saved, "EGP:monthly", {
        currency: "EGP",
        interval: "monthly",
        amountMinor: 12000,
      }),
      "USD:monthly",
      { currency: "USD", interval: "monthly", amountMinor: 2900 }
    )
    const withoutYearly = withPrice(edited, "EGP:yearly", null)

    expect(diffPrices(saved, withoutYearly)).toEqual({
      setPrices: [
        { currency: "EGP", interval: "monthly", amountMinor: 12000 },
        { currency: "USD", interval: "monthly", amountMinor: 2900 },
      ],
      removePrices: [{ currency: "EGP", interval: "yearly" }],
    })
  })

  it("sends nothing when the rows are unchanged", () => {
    const saved = toPriceMap([
      { currency: "EGP", interval: "monthly", amountMinor: 10000 },
    ])
    expect(hasPriceChanges(diffPrices(saved, { ...saved }))).toBe(false)
    expect(hasPriceChanges(diffPrices({}, {}))).toBe(false)
  })

  it("treats a re-typed but equal amount as no change", () => {
    const saved = toPriceMap([
      { currency: "EGP", interval: "monthly", amountMinor: 2900 },
    ])
    expect(
      hasPriceChanges(
        diffPrices(saved, {
          "EGP:monthly": {
            currency: "EGP",
            interval: "monthly",
            amountMinor: 2900,
          },
        })
      )
    ).toBe(false)
  })

  it("reads an amount as minor units and rejects anything else", () => {
    expect(parseAmountMinor("29.00")).toBe(2900)
    expect(parseAmountMinor("29")).toBe(2900)
    expect(parseAmountMinor("29.5")).toBe(2950)
    expect(parseAmountMinor(" 1,299.99 ")).toBe(129999)
    expect(parseAmountMinor("1,299")).toBe(129900)
    expect(parseAmountMinor("0")).toBe(0)
    expect(parseAmountMinor("29.999")).toBeNull()
    expect(parseAmountMinor("-5")).toBeNull()
    // A comma is only a thousands separator: `29,00` could be 29.00 or 2900.00, so it is refused
    // rather than guessed at.
    expect(parseAmountMinor("29,00")).toBeNull()
    expect(parseAmountMinor("1,29")).toBeNull()
    expect(parseAmountMinor("")).toBeNull()
    expect(parseAmountMinor("abc")).toBeNull()
  })

  it("formats minor units back into the input", () => {
    expect(formatAmountMinor(2900)).toBe("29.00")
    expect(formatAmountMinor(0)).toBe("0.00")
    expect(formatAmountMinor(5)).toBe("0.05")
  })
})
