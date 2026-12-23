import { describe, expect, it } from "vitest"
import type { CustomerPaymentDto, SalesInvoiceDto } from "@avuny/contracts"

import {
  receiptAllocationAmount,
  receiptMethodKey,
  receiptOutstandingAfter,
  receiptSettlesInvoice,
} from "./sales-receipt-document"

const invoice = {
  id: "inv-1",
  number: "INV-000001",
  outstandingAmount: "0",
} as unknown as SalesInvoiceDto

const payment = {
  number: "CP-000001",
  method: "cash" as const,
  allocations: [
    {
      id: "a-1",
      salesInvoiceId: "inv-1",
      salesInvoiceNumber: "INV-000001",
      amount: "40000",
    },
  ],
} as unknown as CustomerPaymentDto

describe("sales receipt document", () => {
  it("prints the allocation to this invoice, not the payment total", () => {
    const shared = {
      ...payment,
      amount: "90000",
      allocations: [
        {
          id: "a-1",
          salesInvoiceId: "inv-1",
          salesInvoiceNumber: "INV-000001",
          amount: "40000",
        },
        {
          id: "a-2",
          salesInvoiceId: "inv-2",
          salesInvoiceNumber: "INV-000002",
          amount: "50000",
        },
      ],
    } as unknown as CustomerPaymentDto
    expect(receiptAllocationAmount({ invoice, payment: shared })).toBe("40000")
  })

  it("reports no allocation rather than a zero when the payment does not touch this invoice", () => {
    const other = {
      ...payment,
      allocations: [
        {
          id: "a-9",
          salesInvoiceId: "inv-9",
          salesInvoiceNumber: "INV-000009",
          amount: "5000",
        },
      ],
    } as unknown as CustomerPaymentDto
    expect(receiptAllocationAmount({ invoice, payment: other })).toBeNull()
  })

  it("passes the server's outstanding amount through untouched", () => {
    const partly = {
      ...invoice,
      outstandingAmount: "12345",
    } as unknown as SalesInvoiceDto
    expect(receiptOutstandingAfter({ invoice: partly, payment })).toBe("12345")
  })

  it("calls the invoice settled only when the server's outstanding amount is zero", () => {
    expect(receiptSettlesInvoice({ invoice, payment })).toBe(true)
    const partly = {
      ...invoice,
      outstandingAmount: "1",
    } as unknown as SalesInvoiceDto
    expect(receiptSettlesInvoice({ invoice: partly, payment })).toBe(false)
  })

  it("maps each method to its own copy key rather than printing the enum", () => {
    expect(receiptMethodKey("cash")).toBe("ui.receipt.cash")
    expect(receiptMethodKey("bank")).toBe("ui.receipt.bank")
  })
})
