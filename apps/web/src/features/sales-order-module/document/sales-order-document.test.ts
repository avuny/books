import { describe, expect, it } from "vitest"

import {
  salesOrderDocumentLineLabel,
  salesOrderDocumentTotals,
} from "./sales-order-document"

const amounts = {
  subtotalAmount: "40000",
  discountAmount: "0",
  taxAmount: "0",
  totalAmount: "40000",
  withheldAmount: "0",
}

describe("salesOrderDocumentTotals", () => {
  it("prints subtotal, tax and total, and leaves a zero discount out", () => {
    expect(
      salesOrderDocumentTotals(amounts).map((r) => [r.label, r.amount])
    ).toEqual([
      ["subtotal", "40000"],
      ["tax", "0"],
      ["total", "40000"],
    ])
  })

  it("prints the discount when there is one, in reading order", () => {
    expect(
      salesOrderDocumentTotals({ ...amounts, discountAmount: "5000" }).map(
        (r) => r.label
      )
    ).toEqual(["subtotal", "discount", "tax", "total"])
  })

  it("keeps net due directly under total when tax is withheld, and only then", () => {
    const rows = salesOrderDocumentTotals({
      ...amounts,
      withheldAmount: "1500",
    })
    expect(rows.map((r) => r.label)).toEqual([
      "subtotal",
      "tax",
      "total",
      "withheld",
      "netDue",
    ])
    expect(rows.at(-1)).toEqual({ label: "netDue", amount: "38500" })
  })

  it("passes the order's figures through untouched", () => {
    const rows = salesOrderDocumentTotals({
      subtotalAmount: "12345",
      discountAmount: "0",
      taxAmount: "1852",
      totalAmount: "14197",
      withheldAmount: "0",
    })
    expect(rows.map((r) => r.amount)).toEqual(["12345", "1852", "14197"])
  })
})

describe("salesOrderDocumentLineLabel", () => {
  it("prefers the item name, then the description, then the id", () => {
    expect(
      salesOrderDocumentLineLabel({
        itemName: "Widget",
        description: "d",
        itemId: "i",
      })
    ).toBe("Widget")
    expect(
      salesOrderDocumentLineLabel({
        itemName: "  ",
        description: "d",
        itemId: "i",
      })
    ).toBe("d")
    expect(
      salesOrderDocumentLineLabel({
        itemName: null,
        description: null,
        itemId: "i",
      })
    ).toBe("i")
  })
})
