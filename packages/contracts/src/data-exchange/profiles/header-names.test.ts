import { describe, expect, it } from "vitest"
import { profileHeaderNames } from "./index.js"
import { suggestMapping } from "../mapping/suggest.js"

describe("profileHeaderNames", () => {
  it("is empty for generic and unknown systems and entities", () => {
    expect(profileHeaderNames("generic", "customer")).toEqual({})
    expect(profileHeaderNames("nope", "customer")).toEqual({})
    expect(profileHeaderNames("quickbooks", "sales_order")).toEqual({})
  })
  it("includes only headers seen in a vendor sample or table, never documentation-only ones", () => {
    const qbItem = profileHeaderNames("quickbooks", "item")
    expect(Object.values(qbItem).flat()).not.toContain("SKU")
    const qbAcc = profileHeaderNames("quickbooks", "accounting")
    expect(qbAcc.name).toContain("Account Name")
    expect(qbAcc.code).toContain("Account Number")
  })
  it("lets a vendor header score 95 where the plain name would not match", () => {
    const targets = [{ key: "code", label: { en: "Code", ar: "الرمز" }, type: "text", importable: true, required: false }] as never
    const without = suggestMapping(["Account Number"], targets)
    const withProfile = suggestMapping(["Account Number"], targets, { profileNames: profileHeaderNames("quickbooks", "accounting") })
    expect(withProfile[0]!.rule.confidence).toBe(95)
    expect(without[0]?.rule.confidence ?? 0).toBeLessThan(95)
  })
})
