import { describe, expect, it } from "vitest"
import { MappingDefinitionSchema } from "@avuny/contracts"
import { assembleDocument, totalMismatch, type DocumentDefaults } from "./document-assemble.js"
import { purchaseOrdersDescriptor, salesOrdersDescriptor, splitOrderRow } from "./descriptors/orders.js"
import { validateRow } from "./import-validate.js"

const P = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const W = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
const I1 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"
const I2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"
const U = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"
const L = "ffffffff-ffff-4fff-8fff-ffffffffffff"

const defaults: DocumentDefaults = {
  defaultWarehouseId: W,
  itemUnits: new Map([[I1, U], [I2, U]]),
  singleLocation: new Map([[W, L]]),
}
const row = (rowNo: number, over: Record<string, unknown> = {}, action = "CREATE") => ({
  rowNo,
  action,
  input: { documentKey: "SO-1", partyId: P, orderDate: "2026-01-05", itemId: I1, orderedQty: "2", unitPrice: "1000", ...over },
})

describe("assembleDocument", () => {
  it("builds one create input from the lines and fills unit, warehouse and location", () => {
    const r = assembleDocument("sales", [row(1), row(2, { itemId: I2, taxRateBps: 1400, partyId: undefined })], defaults)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.input).toMatchObject({ partyId: P, orderDate: "2026-01-05", warehouseId: W })
    const lines = r.input.lines as Record<string, unknown>[]
    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatchObject({ itemId: I1, unitId: U, locationId: L, orderedQty: "2", unitPrice: "1000" })
    expect(lines[1]).toMatchObject({ itemId: I2, taxRateBps: 1400 })
  })
  it("uses the purchase field names for a purchase order", () => {
    const r = assembleDocument("purchase", [row(1, { reference: "INV-9", deliveryDate: "2026-02-01" })], defaults)
    expect(r.ok && r.input).toMatchObject({ supplierReference: "INV-9", expectedDeliveryDate: "2026-02-01" })
  })
  it("stops the whole document when one row has errors", () => {
    const r = assembleDocument("sales", [row(1), row(2, {}, "REJECT")], defaults)
    expect(r).toMatchObject({ ok: false, code: "IMPORT_GROUP_INVALID" })
  })
  it("refuses a header that differs between rows", () => {
    const r = assembleDocument("sales", [row(1), row(2, { orderDate: "2026-02-02" })], defaults)
    expect(r).toMatchObject({ ok: false, code: "IMPORT_GROUP_HEADER_MISMATCH" })
  })
  it("needs a single stockable location or a mapped one", () => {
    const none = assembleDocument("sales", [row(1)], { ...defaults, singleLocation: new Map([[W, null]]) })
    expect(none).toMatchObject({ ok: false })
    const mapped = assembleDocument("sales", [row(1, { locationId: L })], { ...defaults, singleLocation: new Map() })
    expect(mapped.ok).toBe(true)
  })
  it("caps the lines at 500", () => {
    const rows = Array.from({ length: 501 }, (_, i) => row(i + 1))
    expect(assembleDocument("sales", rows, defaults)).toMatchObject({ ok: false, code: "IMPORT_GROUP_INVALID" })
  })
})

describe("totalMismatch", () => {
  it("allows one minor unit per line and never changes the total", () => {
    expect(totalMismatch(2000n, "2002", 2)).toBeNull()
    expect(totalMismatch(2000n, "2003", 2)).toMatchObject({ code: "IMPORT_TOTAL_MISMATCH" })
    expect(totalMismatch(null, "5", 1)).toBeNull()
  })
})

describe("order descriptors", () => {
  const cols = ["documentKey", "partyId", "orderDate", "itemId", "orderedQty", "unitPrice"]
  const mapping = MappingDefinitionSchema.parse({
    version: 1,
    entity: "sales_order",
    source: {},
    format: {},
    rules: cols.map((c) => ({ target: c, from: { column: c }, steps: [], onEmpty: "ignore" })),
  })
  const base = { descriptor: salesOrdersDescriptor, mapping, headers: cols, mode: "CREATE_ONLY" as const, existingKeys: new Set<string>() }
  const run = (cells: string[], seen: string[] = [], ext?: Map<string, string[]>) =>
    validateRow({ ...base, cells, seenKeys: new Set(seen), externalIds: ext })
  const ok = ["SO-1", P, "2026-01-05", I1, "2", "1000"]

  it("first row of a document leads and later rows are lines", () => {
    expect(run(ok).action).toBe("CREATE")
    expect(run(ok, ["so-1"]).action).toBe("SKIP")
  })
  it("refuses a document that was imported before", () => {
    const r = run(ok, [], new Map([["SO-1", ["x"]]]))
    expect(r.action).toBe("REJECT")
    expect(r.issues.map((i) => i.code)).toContain("IMPORT_DUPLICATE_EXISTING")
  })
  it("checks the line with the module contract", () => {
    expect(run(["SO-1", P, "2026-01-05", I1, "0", "1000"]).action).toBe("REJECT")
    expect(run(["", P, "2026-01-05", I1, "1", "1000"]).action).toBe("REJECT")
    expect(run(["SO-1", P, "not-a-date", I1, "1", "1000"]).action).toBe("REJECT")
  })
  it("splits header fields by kind", () => {
    expect(splitOrderRow("purchase", { reference: "r", deliveryDate: "2026-01-01" }).header).toMatchObject({ supplierReference: "r", expectedDeliveryDate: "2026-01-01" })
    expect(purchaseOrdersDescriptor.group).toBe(true)
  })
})
