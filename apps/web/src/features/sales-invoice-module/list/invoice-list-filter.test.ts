import { describe, expect, it } from "vitest"

import {
  filterInvoices,
  invoiceTotalsByCurrency,
} from "./invoice-list-filter"
import type { SalesInvoiceDto } from "../types"

const inv = (partial: Partial<SalesInvoiceDto>) =>
  ({
    number: "INV-1",
    customerName: "Acme",
    salesOrderNumber: "SO-1",
    status: "POSTED",
    currency: "EGP",
    total: "10000",
    ...partial,
  }) as SalesInvoiceDto

describe("filterInvoices (#1644)", () => {
  const rows = [
    inv({ number: "INV-1", customerName: "Acme", status: "POSTED" }),
    inv({
      number: "INV-2",
      customerName: "Beta",
      salesOrderNumber: "SO-9",
      status: "DRAFT",
    }),
  ]

  it("filters by scope tab", () => {
    expect(filterInvoices(rows, "DRAFT", "").map((b) => b.number)).toEqual([
      "INV-2",
    ])
    expect(filterInvoices(rows, "all", "")).toHaveLength(2)
  })

  it("searches number, customer and order, case-insensitively", () => {
    expect(filterInvoices(rows, "all", "acme").map((b) => b.number)).toEqual([
      "INV-1",
    ])
    expect(filterInvoices(rows, "all", "so-9").map((b) => b.number)).toEqual([
      "INV-2",
    ])
    expect(filterInvoices(rows, "all", "INV-").map((b) => b.number)).toEqual([
      "INV-1",
      "INV-2",
    ])
    expect(filterInvoices(rows, "all", "nothing")).toEqual([])
  })
})

describe("invoiceTotalsByCurrency (#1644)", () => {
  it("sums minor units per currency, never across currencies", () => {
    const rows = [
      inv({ currency: "EGP", total: "10000" }),
      inv({ currency: "EGP", total: "250" }),
      inv({ currency: "USD", total: "500" }),
    ]
    expect(invoiceTotalsByCurrency(rows)).toEqual([
      { currency: "EGP", totalMinor: "10250" },
      { currency: "USD", totalMinor: "500" },
    ])
    expect(invoiceTotalsByCurrency([])).toEqual([])
  })
})
