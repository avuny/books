import { describe, expect, it } from "vitest"
import { detectSourceSystem } from "./index.js"

/** Header rows are SYNTHETIC, built from the vendor header texts the profiles record. */
describe("detectSourceSystem", () => {
  it("names layout 1 only for two or more layout 1-only headers", () => {
    const r = detectSourceSystem(["Account Number", "Account Name", "Type", "Detail Type"], "accounting")
    expect(r).toMatchObject({ system: "layout_1", confidence: "high", reason: "clear" })
    expect(r.evidence.layout_1).toEqual(["account number", "detail type"])
  })
  it("names layout 2 from layout 2-only headers", () => {
    const r = detectSourceSystem(["Account Code", "Account Name", "Account Type", "Parent Account"], "accounting")
    expect(r).toMatchObject({ system: "layout_2", confidence: "high" })
    expect(detectSourceSystem(["Display Name", "Email ID", "Billing City", "Payment Terms"], "customer").system).toBe("layout_2")
  })
  it("falls back to generic for a header layout 1 and layout 2 both use", () => {
    const r = detectSourceSystem(["Account Name", "Balance"], "accounting")
    expect(r).toMatchObject({ system: "generic", confidence: "none", reason: "no-match" })
  })
  it("does not decide on one vendor-only header", () => {
    const r = detectSourceSystem(["Account Number", "Account Name", "Balance"], "accounting")
    expect(r).toMatchObject({ system: "generic", confidence: "low", reason: "single-hint" })
    expect(r.evidence.layout_1).toEqual(["account number"])
  })
  it("falls back to generic when both vendors match", () => {
    const r = detectSourceSystem(["Account Number", "Detail Type", "Account Code", "Parent Account"], "accounting")
    expect(r).toMatchObject({ system: "generic", confidence: "low", reason: "mixed" })
    expect(Object.keys(r.evidence).sort()).toEqual(["layout_1", "layout_2"])
  })
  it("ignores generic words, case, punctuation and a BOM", () => {
    expect(detectSourceSystem(["Name", "Type", "Description", "Email"], "accounting").confidence).toBe("none")
    expect(detectSourceSystem(["\uFEFFaccount_code", "ACCOUNT-TYPE"], "accounting").system).toBe("layout_2")
  })
  it("gives generic for entities without recorded vendor headers and for plain Avuny files", () => {
    expect(detectSourceSystem(["Display Name", "Email ID"], "sales_order")).toMatchObject({ system: "generic", confidence: "none" })
    expect(detectSourceSystem(["code", "name", "type"], "accounting").system).toBe("generic")
  })
})
