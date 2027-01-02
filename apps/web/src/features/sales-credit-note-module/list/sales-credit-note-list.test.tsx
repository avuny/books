import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

/**
 * #2173: at 390px the eight-column table put the action cell past the right edge, so printing,
 * posting or reversing a note was only reachable by a sideways scroll nobody was told about.
 * The card carries the same block of buttons; one occurrence would mean a layout lost them.
 */
const state = vi.hoisted(() => ({
  notes: [] as unknown[],
  abilities: {
    canCreateNote: true,
    canPostNote: true,
    canReverseNote: true,
    canDeleteNote: true,
  },
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", dir: () => "ltr" },
  }),
  // The list reaches `@/api` for the organization name, and that barrel initialises i18n on
  // import (`src/i18n/i18n.ts` calls `.use(initReactI18next)`). A mock without this export
  // fails the file in CI, where the generated barrel exists (#2175's unit red).
  initReactI18next: { type: "3rdParty", init: () => {} },
}))

vi.mock("@/api", () => ({
  useGetOrganization: () => ({ data: { data: { name: "Org" } } }),
}))

vi.mock("../sales-credit-note-api", () => ({
  useSalesCreditNotes: () => ({ notes: state.notes, isLoading: false }),
  useSalesCreditNoteAbilities: () => state.abilities,
  usePostNoteMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReverseNoteMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteNoteMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock("../dialog", () => ({ InvoiceCreditNoteDialog: () => null }))
vi.mock("../../sales-invoice-module/list/invoice-picker-dialog", () => ({
  InvoicePickerDialog: () => null,
}))
vi.mock("../document", () => ({ CreditNoteDocumentView: () => null }))

import { SalesCreditNoteList } from "./sales-credit-note-list"

const note = (over: Record<string, unknown> = {}) => ({
  id: "cn-1",
  number: "CN-1",
  customerName: "Customer",
  creditDate: "2026-12-20",
  salesInvoiceNumber: "INV-1",
  salesInvoiceId: "inv-1",
  reason: "Return",
  total: "500",
  currency: "EGP",
  status: "DRAFT",
  ...over,
})

const render = () => renderToString(<SalesCreditNoteList orgId="org-1" />)

describe("sales credit note list, phone card (#2173)", () => {
  it("carries the actions in the table cell and on the phone card, not one of them", () => {
    state.notes = [note()]
    const html = render()
    expect(html.split("ui.print.action").length - 1).toBe(2)
  })

  it("shows the same note on the card as in the table", () => {
    state.notes = [note()]
    const html = render()
    expect(html.split("CN-1").length - 1).toBe(2)
  })
})
