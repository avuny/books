import { describe, expect, it } from "vitest"

import { eligibleInvoices } from "./eligible-invoices"
import type { SalesInvoiceDto } from "../types"

const inv = (number: string, status: string, outstandingAmount: string) =>
  ({ number, status, outstandingAmount }) as SalesInvoiceDto

describe("eligibleInvoices (#1554)", () => {
  it("offers only posted invoices with money still owed", () => {
    const rows = [
      inv("INV-1", "POSTED", "57000"),
      inv("INV-2", "POSTED", "0"),
      inv("INV-3", "DRAFT", "57000"),
      inv("INV-4", "REVERSED", "57000"),
    ]
    expect(eligibleInvoices(rows).map((b) => b.number)).toEqual(["INV-1"])
  })
})
