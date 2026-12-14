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

import { assembleJournal } from "./document-assemble.js"
import { journalEntriesDescriptor } from "./descriptors/journals.js"

describe("journal drafts", () => {
  const j = (rowNo: number, over: Record<string, unknown>, action = "CREATE") => ({
    rowNo,
    action,
    input: { documentKey: "JE-1", date: "2026-01-31", accountId: P, ...over },
  })
  it("builds one balanced draft", () => {
    const r = assembleJournal([j(1, { debit: "500" }), j(2, { accountId: W, credit: "500", lineDescription: "x" })])
    expect(r.ok).toBe(true)
    if (r.ok) expect((r.input.lines as unknown[]).length).toBe(2)
  })
  it("refuses unbalanced, single line and rejected-row entries", () => {
    expect(assembleJournal([j(1, { debit: "500" }), j(2, { credit: "400" })])).toMatchObject({ ok: false, code: "IMPORT_GROUP_UNBALANCED" })
    expect(assembleJournal([j(1, { debit: "5" })])).toMatchObject({ ok: false })
    expect(assembleJournal([j(1, { debit: "5" }), j(2, { credit: "5" }, "REJECT")])).toMatchObject({ code: "IMPORT_GROUP_INVALID" })
  })
  it("refuses a date that differs between lines", () => {
    expect(assembleJournal([j(1, { debit: "5" }), j(2, { credit: "5", date: "2026-02-01" })])).toMatchObject({ code: "IMPORT_GROUP_HEADER_MISMATCH" })
  })
  it("checks each line", () => {
    const v = (r: Record<string, unknown>) => journalEntriesDescriptor.validate(r).ok
    expect(v({ documentKey: "a", date: "2026-01-01", accountId: P, debit: "5" })).toBe(true)
    expect(v({ documentKey: "a", date: "2026-01-01", accountId: P, debit: "5", credit: "5" })).toBe(false)
    expect(v({ documentKey: "a", date: "2026-01-01", accountId: P })).toBe(false)
    expect(v({ documentKey: "a", date: "01/01/2026", accountId: P, debit: "5" })).toBe(false)
  })
})

import { assembleAdjustment } from "./document-assemble.js"

describe("stock adjustment drafts", () => {
  const A = "00000000-0000-4000-8000-0000000000a1"
  const row = (rowNo: number, over: Record<string, unknown>, action = "CREATE") => ({
    rowNo,
    action,
    input: { documentKey: "ADJ-1", date: "2026-02-01", warehouseId: "w", reasonId: "r", itemId: `i${rowNo}`, locationId: A, unitId: "u", countedQuantity: "4", ...over },
  })
  it("builds a draft input and never invents a cost", () => {
    const r = assembleAdjustment([row(1, {}), row(2, { unitCost: "250", notes: "n" })])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const lines = r.input.lines as Record<string, unknown>[]
    expect("unitCost" in lines[0]!).toBe(false)
    expect(lines[1]).toMatchObject({ unitCost: "250", notes: "n" })
    expect(JSON.stringify(r.input)).not.toMatch(/snapshotToken|proposedUnitCost|confirm/)
  })
  it("refuses rejected rows, header mismatch and a repeated item and location", () => {
    expect(assembleAdjustment([row(1, {}), row(2, {}, "REJECT")])).toMatchObject({ code: "IMPORT_GROUP_INVALID" })
    expect(assembleAdjustment([row(1, {}), row(2, { date: "2026-03-01" })])).toMatchObject({ code: "IMPORT_GROUP_HEADER_MISMATCH" })
    expect(assembleAdjustment([row(1, { itemId: "x" }), row(2, { itemId: "x" })])).toMatchObject({ code: "IMPORT_GROUP_INVALID" })
  })
})
