import { describe, expect, it } from "vitest"

import {
  buildCreateBill,
  type CreateBillLineInput,
  type CreateBillSourceLine,
} from "./build-create-bill"

const sources: CreateBillSourceLine[] = [
  {
    purchaseReceiptLineId: "11111111-1111-4111-8111-111111111111",
    acceptedQty: "10.000000",
    receiptValue: "100000",
  },
  {
    purchaseReceiptLineId: "22222222-2222-4222-8222-222222222222",
    acceptedQty: "4.000000",
    receiptValue: "40000",
  },
]
const row = (
  patch: Partial<CreateBillLineInput> = {}
): CreateBillLineInput => ({
  quantity: "2",
  netAmount: "200.50",
  taxRate: "",
  ...patch,
})
const header = {
  partyId: "33333333-3333-4333-8333-333333333333",
  supplierInvoiceNumber: " INV-9 ",
  invoiceDate: "2026-12-19",
  dueDate: "",
  notes: "",
}

describe("buildCreateBill (#1652)", () => {
  it("sends the typed quantity and the value in minor units", () => {
    const built = buildCreateBill(
      header,
      sources,
      { [sources[0]!.purchaseReceiptLineId]: row() },
      2
    )
    expect(built.ok).toBe(true)
    if (!built.ok) return
    expect(built.data.partyId).toBe(header.partyId)
    expect(built.data.supplierInvoiceNumber).toBe("INV-9")
    expect(built.data.lines).toEqual([
      {
        purchaseReceiptLineId: sources[0]!.purchaseReceiptLineId,
        billedQty: "2",
        netAmountMinor: "20050",
        taxRateBps: 0,
      },
    ])
  })

  it("leaves a blank line out rather than sending a zero", () => {
    const built = buildCreateBill(
      header,
      sources,
      {
        [sources[1]!.purchaseReceiptLineId]: row({
          quantity: "",
          netAmount: "10",
        }),
      },
      2
    )
    expect(built).toEqual({ ok: false, reason: "empty" })
  })

  it("refuses a quantity above what the receipt accepted", () => {
    const built = buildCreateBill(
      header,
      sources,
      {
        [sources[0]!.purchaseReceiptLineId]: row({
          quantity: "11",
          netAmount: "1",
        }),
      },
      2
    )
    expect(built).toEqual({ ok: false, reason: "quantity" })
  })

  it("refuses a value that is not money in this currency", () => {
    const built = buildCreateBill(
      header,
      sources,
      { [sources[0]!.purchaseReceiptLineId]: row({ netAmount: "1.234" }) },
      2
    )
    expect(built).toEqual({ ok: false, reason: "amount" })
  })

  it("requires an invoice date", () => {
    const built = buildCreateBill(
      { ...header, invoiceDate: "" },
      sources,
      { [sources[0]!.purchaseReceiptLineId]: row({ netAmount: "1" }) },
      2
    )
    expect(built).toEqual({ ok: false, reason: "date" })
  })

  it("carries a typed tax rate as basis points", () => {
    const built = buildCreateBill(
      header,
      sources,
      { [sources[0]!.purchaseReceiptLineId]: row({ taxRate: "14" }) },
      2
    )
    expect(built.ok).toBe(true)
    if (built.ok) expect(built.data.lines[0]!.taxRateBps).toBe(1400)
  })

  it("refuses a rate that is not a percentage", () => {
    const built = buildCreateBill(
      header,
      sources,
      { [sources[0]!.purchaseReceiptLineId]: row({ taxRate: "12.345" }) },
      2
    )
    expect(built).toEqual({ ok: false, reason: "tax" })
  })
})
