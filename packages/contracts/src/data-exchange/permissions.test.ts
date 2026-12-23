import { describe, expect, it } from "vitest"
import { PERMISSION_CATALOG } from "../role/permission-catalog.js"
import { MODULES } from "../modules/registry.js"

const IMPORTABLE = [
  "item",
  "item_category",
  "unit",
  "unit_collection",
  // #571: conversions travel with the unit master data, so they carry the same two actions.
  "unit_conversion",
  "customer",
  "vendor",
  "payment_term",
  "warehouse",
  "warehouse_location",
  "accounting",
  "sales_order",
  "purchase_order",
  "inventory_adjustment",
] as const

describe("import and export permissions", () => {
  it("every importable module has both actions in the permission catalog", () => {
    for (const key of IMPORTABLE) {
      const entry = PERMISSION_CATALOG.find((e) => e.resource === key)
      expect(entry, key).toBeDefined()
      expect(entry!.actions, key).toEqual(expect.arrayContaining(["import", "export"]))
    }
  })

  it("logs one event per job: <module>.imported and <module>.exported", () => {
    for (const key of IMPORTABLE) {
      const actions = MODULES[key].actions as Record<string, { event?: string }>
      expect(actions.import?.event).toBe("imported")
      expect(actions.export?.event).toBe("exported")
    }
  })

  it("no other module gains import or export", () => {
    const extra = Object.entries(MODULES)
      .filter(([k, m]) => "import" in m.actions && !(IMPORTABLE as readonly string[]).includes(k))
      .map(([k]) => k)
    expect(extra).toEqual([])
  })
})
