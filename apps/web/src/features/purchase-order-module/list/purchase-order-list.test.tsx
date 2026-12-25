import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

/**
 * #2173: two layouts render at once - the table below `md`, the card from `md` up - so the row
 * actions have to be in both. At 390px the seven-column table put them past the right edge with
 * nothing saying so, and one occurrence here would mean one layout lost them again.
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

vi.mock("../purchase-order-api", () => ({
  usePurchaseOrderList: () => ({
    orders: state.orders,
    total: state.orders.length,
    isLoading: false,
    error: null,
    refetch: () => {},
  }),
  usePurchaseOrderAbilities: () => state.abilities,
  useConfirmPurchaseOrderMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCancelPurchaseOrderMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeletePurchaseOrderMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock("../components", () => ({
  PurchaseOrderStatusBadge: ({ label }: { label: string }) => <span>{label}</span>,
}))

vi.mock("../lib", () => ({
  usePurchaseOrderLabels: () => ({
    getStatusLabel: (s: string) => `labels.status.${s}`,
  }),
  formatMinorAmount: (amount: string, currency: string) => `${currency} ${amount}`,
}))

vi.mock("@/lib/format-date", () => ({
  formatDateOnly: (date: string) => date,
}))

import { PurchaseOrderList } from "./purchase-order-list"

const order = (over: Record<string, unknown> = {}) => ({
  id: "po-1",
  number: "PO-1",
  partyName: "Supplier",
  orderDate: "2026-12-20",
  expectedDeliveryDate: "2026-12-27",
  totalAmount: "1000",
  currency: "EGP",
  status: "DRAFT",
  ...over,
})

const render = () =>
  renderToString(<PurchaseOrderList orgId="org-1" onViewOrder={() => {}} />)

describe("purchase order list, phone card (#2173)", () => {
  it("carries the row actions in the table cell and on the phone card, not one of them", () => {
    state.orders = [order()]
    const html = render()
    expect(html.split("table.actionsFor").length - 1).toBe(2)
  })

  it("shows the same row on the card as in the table", () => {
    state.orders = [order()]
    const html = render()
    expect(html.split("PO-1").length - 1).toBe(2)
  })
})
