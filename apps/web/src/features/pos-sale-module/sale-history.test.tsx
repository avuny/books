import { beforeEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

import { resources } from "../../i18n/resources"

// A cashier without create:sales-order would get a 403 from the advance route, so the row must not offer the
// action at all. This renders the history and looks for the button, which is the only way to tell "hidden"
// from "shown and failing" (#1589 review).
const state = vi.hoisted(() => ({ canCreate: false, isMobile: false }))

function translate(key: string): string {
  let node: unknown = resources.en["pos-sale"]
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null) return key
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === "string" ? node : key
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => translate(key),
    i18n: { language: "en", dir: () => "ltr" },
  }),
}))

const sales = [
  {
    id: "sale-processing",
    invoiceNumber: null,
    customerName: null,
    isWalkIn: true,
    total: "10000",
    currency: "EGP",
    status: "PROCESSING",
    createdAt: "2026-12-12T10:00:00.000Z",
  },
  {
    id: "sale-done",
    invoiceNumber: "INV-1",
    customerName: null,
    isWalkIn: true,
    total: "10000",
    currency: "EGP",
    status: "COMPLETED",
    createdAt: "2026-12-12T09:00:00.000Z",
  },
  {
    id: "sale-cancelled",
    invoiceNumber: null,
    customerName: null,
    isWalkIn: true,
    total: "10000",
    currency: "EGP",
    status: "CANCELLED",
    createdAt: "2026-12-12T08:00:00.000Z",
  },
  {
    id: "sale-failed",
    invoiceNumber: null,
    customerName: null,
    isWalkIn: true,
    total: "10000",
    currency: "EGP",
    status: "FAILED",
    createdAt: "2026-12-12T07:00:00.000Z",
  },
]

vi.mock("./pos-sale-api", () => ({
  usePosSales: () => ({ items: sales, isLoading: false, error: null }),
  useAdvancePosSaleMutation: () => ({ mutateAsync: vi.fn() }),
  useCancelPosSaleMutation: () => ({ mutateAsync: vi.fn() }),
}))

vi.mock("../sales-order-module/sales-order-api", () => ({
  useSalesOrderAbilities: () => ({ canCreate: state.canCreate }),
}))

vi.mock("./receipt-dialog", () => ({ ReceiptDialog: () => null }))

vi.mock("../../hooks/use-mobile", () => ({ useIsMobile: () => state.isMobile }))

import { SaleHistory } from "./sale-history"

const render = () =>
  renderToString(<SaleHistory orgId="org-1" onNewSale={() => {}} />)
const finishLabel = translate("ui.history.finish")

describe("SaleHistory finish action", () => {
  beforeEach(() => {
    state.canCreate = false
  })

  it("does not offer Finish to a cashier who cannot create sales orders", () => {
    const html = render()
    expect(html).toContain(translate("ui.status.PROCESSING"))
    expect(html).not.toContain(finishLabel)
  })

  it("offers Finish on the abandoned row when the cashier can create sales orders", () => {
    state.canCreate = true
    const html = render()
    expect(html.split(finishLabel).length - 1).toBe(1)
    expect(html).toContain(translate("ui.history.reprint"))
  })
})

// #1677: the register could cancel a sale through the API and had no control for it. What the row offers is the
// whole defect, so these read the rendered buttons rather than the handler.
describe("SaleHistory cancel action", () => {
  // The button's own text, not the word: the Cancelled badge on another row contains "Cancel" too, and a test
  // that counts substrings passes or fails for the wrong reason.
  const cancelButton = `>${translate("ui.history.cancel")}<`

  beforeEach(() => {
    state.canCreate = false
  })

  it("does not offer Cancel to a cashier who cannot create sales orders", () => {
    expect(render()).not.toContain(cancelButton)
  })

  it("offers Cancel on the unfinished rows when the cashier can create sales orders", () => {
    state.canCreate = true
    const html = render()
    // PROCESSING and FAILED are cancellable; the completed and cancelled rows must not offer it.
    expect(html.split(cancelButton).length - 1).toBe(2)
  })

  it("shows a cancelled sale as Cancelled and offers it nothing", () => {
    state.canCreate = true
    const html = render()
    expect(html).toContain(translate("ui.status.CANCELLED"))
    // Nothing to finish, reprint or cancel on that row: its documents are already reversed.
    const cancelledRow = html.slice(
      html.indexOf(translate("ui.status.CANCELLED"))
    )
    expect(cancelledRow).not.toContain(finishLabel)
  })

  // #1625 ruling: the label says the documents were reversed, and the total reads as history - muted and
  // struck - while FAILED keeps its own label and a live total, because its next move differs.
  it("labels a cancelled sale as documents reversed and strikes only its total", () => {
    state.canCreate = true
    const html = render()
    expect(translate("ui.status.CANCELLED")).toBe(
      "Cancelled — documents reversed"
    )
    expect(html).toContain("Cancelled — documents reversed")
    expect(html).toContain(translate("ui.status.FAILED"))
    expect(html.split("line-through").length - 1).toBe(1)
    expect(html.split("text-muted-foreground line-through").length - 1).toBe(1)
  })
})

// #1677: on a phone the table could not show the row's actions and the status at the same time, so the history
// renders as cards below the breakpoint. The card has to carry the same controls as the row.
describe("SaleHistory on a phone", () => {
  const cancelButton = `>${translate("ui.history.cancel")}<`

  beforeEach(() => {
    state.canCreate = true
    state.isMobile = true
  })

  it("renders cards rather than a table, and keeps the actions on them", () => {
    const html = render()
    expect(html).not.toContain("<table")
    expect(html).toContain("<ul")
    // The unfinished sales still offer Cancel, and the cancelled one still shows its label and struck total.
    expect(html.split(cancelButton).length - 1).toBe(2)
    expect(html).toContain(translate("ui.status.CANCELLED"))
    expect(html.split("line-through").length - 1).toBe(1)
  })
})
