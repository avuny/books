import { describe, expect, it } from "vitest"

import { creditNoteDocumentTotals } from "./credit-note-document"

const plain = {
  netAmount: "10000",
  taxAmount: "1400",
  withheldAmount: "0",
  total: "11400",
}

describe("creditNoteDocumentTotals", () => {
  it("prints net, tax and total, and leaves withholding out when the note reverses none", () => {
    expect(creditNoteDocumentTotals(plain).map((row) => row.label)).toEqual([
      "net",
      "tax",
      "total",
    ])
  })

  it("prints withholding when the note reverses some, before the total", () => {
    const rows = creditNoteDocumentTotals({ ...plain, withheldAmount: "400" })
    expect(rows.map((row) => row.label)).toEqual([
      "net",
      "tax",
      "withheld",
      "total",
    ])
    expect(rows[2]!.amount).toBe("400")
  })

  it("passes the amounts through untouched", () => {
    expect(
      creditNoteDocumentTotals({ ...plain, total: "1150" }).at(-1)
    ).toEqual({ label: "total", amount: "1150" })
  })
})
