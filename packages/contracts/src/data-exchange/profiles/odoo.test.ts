import { describe, expect, it } from "vitest"
import { ODOO_PROFILE as P, checkOdooExternalIds, fillDownOrderKey, odooExternalId, parseOdooHeader, splitOdooMany2many } from "./index.js"

/** SYNTHETIC rows from the documentation, not an Odoo export. */
describe("Odoo profile", () => {
  it("states provenance and marks only the documented example headers as seen", () => {
    expect(P.fixtureOrigin).toBe("synthetic-from-documentation")
    const seen = P.entities.customer!.fields.filter((f) => f.headerSeen === "sample").map((f) => f.name)
    expect(seen).toEqual(["External ID", "Name", "Is a Company", "Related Company/External ID"])
    expect(P.entities.item!.fields).toEqual([])
    expect(P.entities.item!.supportLevel).toBe("BEST_EFFORT")
  })
  it("parses relation suffixes", () => {
    expect(parseOdooHeader("Country/External ID")).toEqual({ field: "Country", by: "external-id" })
    expect(parseOdooHeader("Country/Database ID")).toEqual({ field: "Country", by: "database-id" })
    expect(parseOdooHeader("Product Attributes / Attribute / ID")).toEqual({ field: "Product Attributes / Attribute", by: "external-id" })
    expect(parseOdooHeader("Name")).toEqual({ field: "Name", by: "name" })
  })
  it("splits many2many cells", () => {
    expect(splitOdooMany2many("Manufacturer,Retailer")).toEqual(["Manufacturer", "Retailer"])
    expect(splitOdooMany2many(" a , b ,")).toEqual(["a", "b"])
  })
  it("fills order keys down over continuation rows (one2many)", () => {
    const rows = [
      { Order: "SO1", Customer: "Nile Co", Product: "Pen", Qty: "2" },
      { Order: "", Customer: "", Product: "Ink", Qty: "1" },
      { Order: "SO2", Customer: "Delta", Product: "Pen", Qty: "5" },
    ]
    const r = fillDownOrderKey(rows, "Order", ["Order", "Customer"])
    expect(r.rows.map((x) => x.Order)).toEqual(["SO1", "SO1", "SO2"])
    expect(r.warnings).toEqual([])
  })
  it("reports an orphan continuation row and a continuation row that fills order columns", () => {
    const orphan = fillDownOrderKey([{ Order: "", Customer: "", Product: "Pen" }], "Order", ["Order", "Customer"])
    expect(orphan.rows).toEqual([])
    expect(orphan.warnings[0]!.code).toBe("COMPAT_RECORD_OMITTED")
    const extra = fillDownOrderKey([{ Order: "SO1", Customer: "A", Product: "x" }, { Order: "", Customer: "B", Product: "y" }], "Order", ["Order", "Customer"])
    expect(extra.warnings[0]!.field).toBe("Customer")
    expect(extra.rows[1]!.Order).toBe("SO1")
  })
  it("builds prefixed External IDs and flags duplicates and bare numbers", () => {
    expect(odooExternalId("item", "abc")).toBe("avuny:item:abc")
    expect(checkOdooExternalIds(["a_1", "a_1", "7", ""]).map((x) => x.message.slice(0, 20))).toEqual(["External ID a_1 is u", "External ID 7 has no"])
  })
})
