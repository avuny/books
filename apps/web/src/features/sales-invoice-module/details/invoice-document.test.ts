import { describe, expect, it } from "vitest"

import {
  invoiceDocumentLineLabel,
  invoiceDocumentTotals,
} from "./invoice-document"

const plain = {
  subtotal: "10000",
  discountAmount: "0",
  taxAmount: "1400",
  total: "11400",
  withheldAmount: "0",
  netDue: "11400",
  creditedAmount: "0",
  paidAmount: "0",
  outstandingAmount: "11400",
}

describe("invoiceDocumentTotals", () => {
  it("prints the four rows a plain invoice needs and none of the zero ones", () => {
    expect(invoiceDocumentTotals(plain).map((row) => row.label)).toEqual([
      "subtotal",
      "tax",
      "total",
      "outstanding",
    ])
  })

  it("prints a discount only when there is one", () => {
    const labels = invoiceDocumentTotals({
      ...plain,
      discountAmount: "500",
    }).map((row) => row.label)
    expect(labels).toEqual([
      "subtotal",
      "discount",
      "tax",
      "total",
      "outstanding",
    ])
  })

  it("keeps net due under the total when tax is withheld, then credited, paid and outstanding", () => {
    const labels = invoiceDocumentTotals({
      ...plain,
      withheldAmount: "400",
      netDue: "11000",
      creditedAmount: "1000",
      paidAmount: "2000",
      outstandingAmount: "8000",
    }).map((row) => row.label)
    expect(labels.slice(labels.indexOf("withheld"))).toEqual([
      "withheld",
      "netDue",
      "credited",
      "paid",
      "outstanding",
    ])
  })

  it("passes the amounts through untouched", () => {
    const rows = invoiceDocumentTotals({ ...plain, outstandingAmount: "1150" })
    expect(rows[rows.length - 1]).toEqual({
      label: "outstanding",
      amount: "1150",
    })
  })
})

describe("invoiceDocumentLineLabel", () => {
  it("prefers the item name, then the description, then the id", () => {
    expect(
      invoiceDocumentLineLabel({
        itemName: "Widget",
        description: "Blue",
        itemId: "item-1",
      })
    ).toBe("Widget")
    expect(
      invoiceDocumentLineLabel({
        itemName: null,
        description: "Blue",
        itemId: "item-1",
      })
    ).toBe("Blue")
    expect(
      invoiceDocumentLineLabel({
        itemName: "  ",
        description: null,
        itemId: "item-1",
      })
    ).toBe("item-1")
  })
})
