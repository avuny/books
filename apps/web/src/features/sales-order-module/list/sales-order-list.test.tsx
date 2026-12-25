import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

/**
 * #2173: the list renders two layouts at once - the table, hidden below `md`, and the card,
 * hidden from `md` up. At 390px the seven-column table put the row actions past the right edge
 * with nothing saying they were there, so the action has to be in both layouts. One occurrence
 * would mean one of the two lost it, which is the defect itself.
 */
const state = vi.hoisted(() => ({
  orders: [] as unknown[],
  abilities: { canConfirm: true, canCancel: true, canDelete: true, canCreate: true },
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", dir: () => "ltr" },
  }),
}))

vi.mock("../sales-order-api", () => ({
  useSalesOrderList: () => ({
    orders: state.orders,
    total: state.orders.length,
    isLoading: false,
    error: null,
    refetch: () => {},
  }),
  useSalesOrderAbilities: () => state.abilities,
  useConfirmSalesOrderMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCancelSalesOrderMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteSalesOrderMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock("../components", () => ({
  SalesOrderStatusBadge: ({ label }: { label: string }) => <span>{label}</span>,
}))

vi.mock("../lib", () => ({
  useSalesOrderLabels: () => ({ getStatusLabel: (s: string) => `labels.status.${s}` }),
  formatMinorAmount: (amount: string, currency: string) => `${currency} ${amount}`,
}))

vi.mock("@/lib/format-date", () => ({
  formatDateOnly: (date: string) => date,
}))

import { SalesOrderList } from "./sales-order-list"

const order = (over: Record<string, unknown> = {}) => ({
  id: "so-1",
  number: "SO-1",
  partyName: "Customer",
  orderDate: "2026-12-20",
  requestedDeliveryDate: "2026-12-27",
  totalAmount: "1000",
  currency: "EGP",
  status: "DRAFT",
  ...over,
})

const render = () =>
  renderToString(<SalesOrderList orgId="org-1" onViewOrder={() => {}} />)

describe("sales order list, phone card (#2173)", () => {
  it("carries the row actions in the table cell and on the phone card, not one of them", () => {
    state.orders = [order()]
    const html = render()
    expect(html.split("table.actionsFor").length - 1).toBe(2)
  })

  it("shows the same row on the card as in the table", () => {
    state.orders = [order()]
    const html = render()
    expect(html.split("SO-1").length - 1).toBe(2)
  })
})
