import { describe, expect, it } from "vitest"
import {
  AgingDataSchema,
  ChartDataSchema,
  parseWith,
  sharePercent,
} from "./dashboard-widgets"

describe("widget parsing", () => {
  it("accepts a chart and refuses a decimal value", () => {
    const ok = {
      currency: "EGP",
      series: [
        {
          key: "income",
          basis: "ledger",
          points: [{ month: "2026-11", value: "100" }],
          otherCurrencyCount: 0,
        },
      ],
    }
    expect(parseWith(ChartDataSchema, ok)).not.toBeNull()
    expect(
      parseWith(ChartDataSchema, {
        ...ok,
        series: [
          { ...ok.series[0], points: [{ month: "2026-11", value: "1.5" }] },
        ],
      })
    ).toBeNull()
  })
  it("refuses an aging response without a currency", () => {
    expect(parseWith(AgingDataSchema, { asOf: "2026-11-30" })).toBeNull()
  })
})

describe("sharePercent", () => {
  it("is exact and bounded", () => {
    expect(sharePercent("25", "100")).toBe(25)
    expect(sharePercent("1", "3")).toBe(33.33)
    expect(sharePercent("-5", "100")).toBe(0)
    expect(sharePercent("5", "0")).toBe(0)
    expect(sharePercent("9007199254740993", "9007199254740993")).toBe(100)
  })
})
