import { describe, expect, it } from "vitest"
import en from "./locales/en.json" with { type: "json" }
import ar from "./locales/ar.json" with { type: "json" }
import { SalesOrderErrorCode } from "./errors.js"

function leafPaths(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return value !== null && typeof value === "object"
      ? leafPaths(value as Record<string, unknown>, path)
      : [path]
  })
}

const placeholders = (text: string) => (text.match(/\{[a-zA-Z0-9_-]+\}/g) ?? []).sort()

describe("sales-order locales", () => {
  it("en.json and ar.json have identical keys", () => {
    expect(leafPaths(ar).sort()).toEqual(leafPaths(en).sort())
  })

  it("the Arabic empty state names a sales order, not a purchase order", () => {
    // The Arabic block was lifted from purchase-order/locales/ar.json and the
    // document noun was never changed, so the sales-orders screen read
    // "no purchase orders" to an Arabic reader (#2176).
    expect(ar.empty.title).toContain("بيع")
    for (const text of [ar.empty.title, ar.empty.description]) {
      expect(text).not.toContain("شراء")
    }
  })

  it("no Arabic error message names a purchase order", () => {
    // The errors block was lifted from purchase-order/locales/ar.json with the document noun
    // unchanged, so an Arabic reader who hit one of these on a sales order was told the problem
    // was with a purchase order (#2184). The empty state has its own guard above (#2176).
    const errors = ar.errors as Record<string, string>
    expect(Object.keys(errors).length).toBeGreaterThan(0)
    for (const [code, text] of Object.entries(errors)) {
      expect(text, `${code} still names a purchase order`).not.toContain("الشراء")
    }
  })

  it("every error code has a translation in both locales", () => {
    for (const code of Object.values(SalesOrderErrorCode)) {
      expect((en.errors as Record<string, string>)[code]).toBeTruthy()
      expect((ar.errors as Record<string, string>)[code]).toBeTruthy()
    }
  })

  it("uses single-brace placeholders that match across locales", () => {
    const flat = (o: Record<string, unknown>) =>
      Object.fromEntries(leafPaths(o).map((p) => [p, p.split(".").reduce<any>((a, k) => a[k], o) as string]))
    const e = flat(en)
    const a = flat(ar)
    for (const key of Object.keys(e)) {
      expect(e[key]).not.toMatch(/\{\{/)
      expect(placeholders(a[key]!)).toEqual(placeholders(e[key]!))
    }
  })
})
