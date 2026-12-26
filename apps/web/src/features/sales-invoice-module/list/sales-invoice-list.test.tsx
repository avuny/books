import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

/**
 * #2173: eight columns at 390px put `status` and `payment` past the right edge with no
 * affordance saying so. The card carries every column the table does, so the row has to
 * appear in both layouts - the invoice number twice, once per layout.
 */
const state = vi.hoisted(() => ({ invoices: [] as unknown[] }))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", dir: () => "ltr" },
  }),
}))

vi.mock("../sales-invoice-api", () => ({
  useSalesInvoices: () => ({
    invoices: state.invoices,
    isLoading: false,
    error: null,
    refetch: () => {},
  }),
}))

import { SalesInvoiceList } from "./sales-invoice-list"

const invoice = (over: Record<string, unknown> = {}) => ({
  id: "inv-1",
  number: "INV-1",
  customerName: "Customer",
  salesOrderNumber: "SO-1",
  dueDate: "2026-12-31",
  total: "1000",
  outstandingAmount: "400",
  currency: "EGP",
  status: "POSTED",
  paymentStatus: "PARTIALLY_PAID",
  ...over,
})

const render = () =>
  renderToString(<SalesInvoiceList orgId="org-1" onViewInvoice={() => {}} />)

describe("sales invoice list, phone card (#2173)", () => {
  it("renders the row in the table and on the phone card, not one of them", () => {
    state.invoices = [invoice()]
    const html = render()
    expect(html.split("INV-1").length - 1).toBe(2)
  })

  it("carries the columns that used to fall off the edge onto the card", () => {
    state.invoices = [invoice()]
    const html = render()
    expect(html.split("labels.paymentStatus.PARTIALLY_PAID").length - 1).toBe(2)
  })
})
