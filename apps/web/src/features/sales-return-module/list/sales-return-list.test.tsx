import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

/**
 * #2167: the action must be offered exactly where it can work - a posted return, to a person who
 * may create and post a credit note - and nowhere else. A button that opens a dialog the API will
 * refuse is worse than no button.
 */
const state = vi.hoisted(() => ({
  returns: [] as unknown[],
  abilities: {
    canPostReturn: true,
    canReverseReturn: true,
    canDeleteReturn: true,
  },
  noteAbilities: {
    canCreateNote: true,
    canPostNote: true,
    canReverseNote: true,
    canDeleteNote: true,
  },
  invoices: [] as unknown[],
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", dir: () => "ltr" },
  }),
}))

vi.mock("../sales-return-api", () => ({
  useSalesReturns: () => ({
    returns: state.returns,
    isLoading: false,
    error: null,
    refetch: () => {},
  }),
  useSalesReturnAbilities: () => state.abilities,
  usePostReturnMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReverseReturnMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteReturnMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock("../../sales-credit-note-module/sales-credit-note-api", () => ({
  useSalesCreditNoteAbilities: () => state.noteAbilities,
}))

vi.mock("../../sales-invoice-module/sales-invoice-api", () => ({
  useSalesInvoices: () => ({ invoices: state.invoices, isLoading: false }),
}))

import { SalesReturnList } from "./sales-return-list"

const salesReturn = (over: Record<string, unknown> = {}) => ({
  id: "ret-1",
  number: "SR-1",
  salesDeliveryId: "dlv-1",
  salesDeliveryNumber: "DL-1",
  customerName: "Customer",
  returnDate: "2026-12-20",
  status: "POSTED",
  currency: "EGP",
  totalCost: "1000",
  lines: [{ id: "line-1" }],
  ...over,
})

const render = () => renderToString(<SalesReturnList orgId="org-1" />)

describe("sales return list, credit note action (#2167)", () => {
  it("offers the credit note action on a posted return when the person may create and post a note", () => {
    state.returns = [salesReturn()]
    expect(render()).toContain("ui.creditNote.action")
  })

  /**
   * #2172: the list renders two layouts at once - the table, hidden below `md`, and the card,
   * hidden from `md` up - so the action has to be in both. One occurrence would mean one of the
   * two layouts lost it, which is exactly the defect that put the buttons past the edge of a
   * seven-column table on a phone.
   */
  it("carries the action in the table cell and on the phone card, not one of them", () => {
    state.returns = [salesReturn()]
    const html = render()
    expect(html.split("ui.creditNote.action").length - 1).toBe(2)
  })

  it("does not offer it on a draft return - there is no posted return to link the note to", () => {
    state.returns = [salesReturn({ status: "DRAFT" })]
    expect(render()).not.toContain("ui.creditNote.action")
  })

  it("does not offer it without create:sales-credit-note", () => {
    state.returns = [salesReturn()]
    state.noteAbilities = { ...state.noteAbilities, canCreateNote: false }
    expect(render()).not.toContain("ui.creditNote.action")
    state.noteAbilities = { ...state.noteAbilities, canCreateNote: true }
  })

  /**
   * #2181: the card's `wrap` renders `break-words`, and a break after a hyphen is ordinary CSS
   * line-breaking - so `2026-12-25` came out as "2026-12-" / "25" and the delivery number as
   * "DN-" / "000002" at 390px. A document number read as two lines is a different number. The
   * nowrap is the fix; this test is what keeps it from being quietly dropped again.
   */
  it("keeps the return date and the delivery number whole on the phone card", () => {
    state.returns = [
      salesReturn({
        returnDate: "2026-12-25",
        salesDeliveryNumber: "DN-000002",
      }),
    ]
    const html = render()
    expect(html).toContain('<span class="whitespace-nowrap">2026-12-25</span>')
    expect(html).toContain('<span class="whitespace-nowrap">DN-000002</span>')
  })

  it("does not offer it without post:sales-credit-note, because the flow posts what it creates", () => {
    state.returns = [salesReturn()]
    state.noteAbilities = { ...state.noteAbilities, canPostNote: false }
    expect(render()).not.toContain("ui.creditNote.action")
    state.noteAbilities = { ...state.noteAbilities, canPostNote: true }
  })
})
