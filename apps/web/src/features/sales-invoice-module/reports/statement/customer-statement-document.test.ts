import { describe, expect, it } from "vitest"

import {
  statementDocumentLines,
  statementHasActivity,
  statementLineKindKey,
} from "./customer-statement-document"

const line = {
  kind: "INVOICE" as const,
  date: "2026-12-21",
  number: "INV-000001",
  reference: null,
  charge: "40000",
  payment: "0",
  balance: "40000",
}

describe("customer statement document", () => {
  it("prints the server's lines in the order the server sent them", () => {
    const lines = [
      line,
      {
        ...line,
        kind: "PAYMENT" as const,
        number: "PAY-1",
        charge: "0",
        payment: "10000",
        balance: "30000",
      },
    ]
    expect(statementDocumentLines({ lines }).map((l) => l.number)).toEqual([
      "INV-000001",
      "PAY-1",
    ])
  })

  it("does not recompute the running balance", () => {
    const odd = [{ ...line, balance: "1" }]
    expect(statementDocumentLines({ lines: odd })[0].balance).toBe("1")
  })

  it("treats an empty range as a statement with no activity, not as nothing to print", () => {
    expect(statementHasActivity({ lines: [] })).toBe(false)
    expect(statementHasActivity({ lines: [line] })).toBe(true)
  })

  it("maps each kind to its own copy key rather than printing the enum", () => {
    expect(statementLineKindKey("INVOICE")).toBe("ui.statement.kind.INVOICE")
    expect(statementLineKindKey("CREDIT_NOTE")).toBe(
      "ui.statement.kind.CREDIT_NOTE"
    )
  })
})
