import { describe, expect, it } from "vitest"
import { buildInvoiceUpdate } from "./build-update"

const L = "11111111-1111-4111-8111-111111111111"
const M = "22222222-2222-4222-8222-222222222222"
const base = {
  invoiceDate: "2026-11-30",
  dueDate: "",
  notes: "",
  lines: [{ salesDeliveryLineId: L, quantity: "2", description: "" }],
}

describe("buildInvoiceUpdate", () => {
  it("sends a null due date when blank so the server recalculates it from the term", () => {
    const r = buildInvoiceUpdate(base)
    expect(r).toMatchObject({ ok: true, data: { dueDate: null, notes: null } })
  })
  it("drops lines with a blank or zero quantity", () => {
    const r = buildInvoiceUpdate({
      ...base,
      lines: [
        ...base.lines,
        { salesDeliveryLineId: M, quantity: "0", description: "" },
      ],
    })
    expect(r.ok && r.data.lines?.map((l) => l.salesDeliveryLineId)).toEqual([L])
  })
  it("rejects an invoice with no lines left", () => {
    expect(
      buildInvoiceUpdate({
        ...base,
        lines: [{ salesDeliveryLineId: L, quantity: "", description: "" }],
      }).ok
    ).toBe(false)
  })
  it("rejects a malformed quantity or date", () => {
    expect(
      buildInvoiceUpdate({
        ...base,
        lines: [{ salesDeliveryLineId: L, quantity: "abc", description: "" }],
      }).ok
    ).toBe(false)
    expect(buildInvoiceUpdate({ ...base, invoiceDate: "30/11/2026" }).ok).toBe(
      false
    )
  })
})
