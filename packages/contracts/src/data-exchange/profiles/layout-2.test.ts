import { describe, expect, it } from "vitest"
import { LAYOUT_2_PROFILE as P, LAYOUT_2_EXPORT_ROW_CAP, checkLayout2Row } from "./index.js"

/** SYNTHETIC rows from the documentation, not layout 2 sample files. */
describe("layout 2 profile", () => {
  it("states provenance and uses only layout 2's own mapping table as header evidence", () => {
    expect(P.fixtureOrigin).toBe("synthetic-from-documentation")
    for (const e of Object.values(P.entities)) for (const field of e.fields) expect(field.headerSeen).toBe("vendor-table")
  })
  it("lists the mandatory fields the page names", () => {
    const req = (k: string) => P.entities[k]!.fields.filter((x) => x.required).map((x) => x.name)
    expect(req("item")).toEqual(["Item Name", "Rate", "Purchase Rate", "Purchase Account"])
    expect(req("vendor")).toEqual(["Vendor Display Name", "Currency Code"])
    expect(req("accounting")).toEqual(["Account Name", "Account Type", "Currency"])
  })
  it("maps opening stock columns to our opening stock fields", () => {
    const t = Object.fromEntries(P.entities.item!.fields.map((x) => [x.name, x.target]))
    expect(t["Initial Stock"]).toBe("openingQuantity")
    expect(t["Initial Stock Rate"]).toBe("openingCost")
  })
  it("flags missing mandatory values and dropped fields", () => {
    expect(checkLayout2Row("vendor", { displayName: "Nile Supply" }).map((x) => x.field)).toEqual(["currency"])
    expect(checkLayout2Row("vendor", { displayName: "Nile Supply", currency: "EGP" })).toEqual([])
    const item = checkLayout2Row("item", { name: "Pen", isBatchTracked: true, inventoryValuationMethod: "fifo" })
    expect(item.map((x) => x.field)).toEqual(["sellingPrice", "costPrice", "purchaseAccount", "isBatchTracked", "inventoryValuationMethod"])
  })
  it("knows the export cap", () => {
    expect(LAYOUT_2_EXPORT_ROW_CAP).toBe(25000)
  })
})
