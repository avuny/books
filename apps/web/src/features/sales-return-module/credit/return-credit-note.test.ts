import { describe, expect, it } from "vitest"

import type { SalesInvoiceDto } from "../../sales-invoice-module/types"
import { invoicesForReturn } from "./return-credit-note"

/**
 * #2167: the invoice for a return is resolved from the DTOs already in hand, and the rule that
 * matters is that it never guesses. A wrong pick would credit the wrong invoice, which moves money
 * between documents - so a delivery invoiced twice offers both, and a delivery with nothing left to
 * credit offers nothing.
 */
const DELIVERY = "11111111-1111-4111-8111-111111111111"
const OTHER_DELIVERY = "22222222-2222-4222-8222-222222222222"

const invoice = (over: Partial<SalesInvoiceDto> = {}): SalesInvoiceDto =>
  ({
    id: "inv-1",
    number: "INV-1",
    status: "POSTED",
    currency: "EGP",
    outstandingAmount: "1000",
    lines: [
      { id: "line-1", salesDeliveryId: DELIVERY, salesDeliveryLineId: "dl-1" },
    ],
    ...over,
  }) as unknown as SalesInvoiceDto

const ret = { salesDeliveryId: DELIVERY }

describe("invoicesForReturn", () => {
  it("finds the posted invoice whose line was billed from the return's delivery", () => {
    expect(invoicesForReturn(ret, [invoice()]).map((i) => i.id)).toEqual(["inv-1"])
  })

  it("offers every matching invoice rather than picking one", () => {
    const first = invoice({ id: "inv-1" })
    const second = invoice({ id: "inv-2" })
    expect(invoicesForReturn(ret, [first, second]).map((i) => i.id)).toEqual([
      "inv-1",
      "inv-2",
    ])
  })

  it("ignores invoices billed from a different delivery", () => {
    const other = invoice({
      id: "inv-other",
      lines: [{ id: "line-9", salesDeliveryId: OTHER_DELIVERY, salesDeliveryLineId: "dl-9" }],
    } as unknown as Partial<SalesInvoiceDto>)
    expect(invoicesForReturn(ret, [other])).toEqual([])
  })

  it("ignores a draft invoice - a credit note is always against a posted invoice", () => {
    expect(invoicesForReturn(ret, [invoice({ status: "DRAFT" })])).toEqual([])
  })

  it("ignores an invoice with nothing left owed, because the credit could not exceed it", () => {
    expect(invoicesForReturn(ret, [invoice({ outstandingAmount: "0" })])).toEqual([])
  })

  it("finds nothing when the return's delivery was never invoiced", () => {
    expect(invoicesForReturn(ret, [])).toEqual([])
  })
})
