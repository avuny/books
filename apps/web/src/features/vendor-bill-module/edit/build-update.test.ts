import { describe, expect, it } from "vitest"
import { buildBillUpdate, type BillEditValues } from "./build-update"

const L = "11111111-1111-4111-8111-111111111111"
const M = "22222222-2222-4222-8222-222222222222"
const line = {
  purchaseReceiptLineId: L,
  billedQty: "2",
  netAmount: "125.50",
  taxRate: "14",
  description: "",
}
const base: BillEditValues = {
  supplierInvoiceNumber: " INV-9 ",
  invoiceDate: "2026-11-30",
  dueDate: "",
  notes: "",
  lines: [line],
}

describe("buildBillUpdate", () => {
  it("converts money to minor units and percent to basis points, and trims text", () => {
    const r = buildBillUpdate(base, 2)
    expect(r).toMatchObject({
      ok: true,
      data: {
        supplierInvoiceNumber: "INV-9",
        dueDate: null,
        notes: null,
        lines: [
          {
            purchaseReceiptLineId: L,
            billedQty: "2",
            netAmountMinor: "12550",
            taxRateBps: 1400,
            description: null,
          },
        ],
      },
    })
  })
  it("uses the currency's decimals (0 for JPY-like currencies)", () => {
    const r = buildBillUpdate(
      { ...base, lines: [{ ...line, netAmount: "300" }] },
      0
    )
    expect(r.ok && r.data.lines?.[0]?.netAmountMinor).toBe("300")
    expect(
      buildBillUpdate({ ...base, lines: [{ ...line, netAmount: "300.5" }] }, 0)
    ).toEqual({ ok: false, message: "invalid-money" })
  })
  it("drops zero-quantity lines and rejects an empty bill", () => {
    const two = buildBillUpdate(
      {
        ...base,
        lines: [line, { ...line, purchaseReceiptLineId: M, billedQty: "0" }],
      },
      2
    )
    expect(
      two.ok && two.data.lines?.map((l) => l.purchaseReceiptLineId)
    ).toEqual([L])
    expect(
      buildBillUpdate({ ...base, lines: [{ ...line, billedQty: "" }] }, 2).ok
    ).toBe(false)
  })
  it("rejects a bad tax rate, bad amount and bad date", () => {
    expect(
      buildBillUpdate({ ...base, lines: [{ ...line, taxRate: "150" }] }, 2)
    ).toEqual({ ok: false, message: "invalid-rate" })
    expect(
      buildBillUpdate({ ...base, lines: [{ ...line, netAmount: "abc" }] }, 2)
    ).toEqual({ ok: false, message: "invalid-money" })
    expect(buildBillUpdate({ ...base, invoiceDate: "30/11/2026" }, 2).ok).toBe(
      false
    )
  })
})
