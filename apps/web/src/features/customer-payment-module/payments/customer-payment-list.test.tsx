import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

/**
 * #2173: at 390px the eight-column table put the action cell past the right edge, so posting,
 * reversing or deleting a payment was only reachable by a sideways scroll nobody was told
 * about. The card carries the same block of buttons; one occurrence would mean a layout lost them.
 */
const state = vi.hoisted(() => ({
  payments: [] as unknown[],
  abilities: {
    canCreatePayment: true,
    canPostPayment: true,
    canReversePayment: true,
    canDeletePayment: true,
  },
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", dir: () => "ltr" },
  }),
}))

vi.mock("../customer-payment-api", () => ({
  useCustomerPayments: () => ({ payments: state.payments, isLoading: false }),
  useCustomerPaymentAbilities: () => state.abilities,
  usePostPaymentMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReversePaymentMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeletePaymentMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock("../dialog", () => ({ InvoicePaymentDialog: () => null }))
vi.mock("../../sales-invoice-module/list/invoice-picker-dialog", () => ({
  InvoicePickerDialog: () => null,
}))

import { CustomerPaymentList } from "./customer-payment-list"

const payment = (over: Record<string, unknown> = {}) => ({
  id: "pay-1",
  number: "PAY-1",
  partyName: "Customer",
  paymentDate: "2026-12-20",
  method: "CASH",
  amount: "400",
  currency: "EGP",
  status: "DRAFT",
  allocations: [{ salesInvoiceNumber: "INV-1", salesInvoiceId: "inv-1" }],
  ...over,
})

const render = () => renderToString(<CustomerPaymentList orgId="org-1" />)

describe("customer payment list, phone card (#2173)", () => {
  it("carries the actions in the table cell and on the phone card, not one of them", () => {
    state.payments = [payment()]
    const html = render()
    expect(html.split("ui.post").length - 1).toBe(2)
  })

  it("shows the same payment on the card as in the table", () => {
    state.payments = [payment()]
    const html = render()
    expect(html.split("PAY-1").length - 1).toBe(2)
  })
})
