import { describe, expect, it, vi } from "vitest"

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", dir: () => "ltr" },
  }),
}))

vi.mock("../sales-credit-note-api", () => ({
  useCreateNoteMutation: () => ({ mutateAsync: vi.fn() }),
  usePostNoteMutation: () => ({ mutateAsync: vi.fn() }),
}))

import { creditNoteCreateBody } from "./credit-note-dialog"

/**
 * #2167: the return link is the whole point of the new path. Without it in the create body the
 * note is unlinked, the return's reversal is not blocked (#967), and the screen would have changed
 * nothing except where a button sits.
 */
describe("creditNoteCreateBody", () => {
  const base = {
    invoiceId: "inv-1",
    creditDate: "2026-12-25",
    amountMinor: "1000",
    reason: "Damaged",
  }

  it("carries the return id when the note is created from a return", () => {
    expect(creditNoteCreateBody({ ...base, salesReturnId: "ret-1" })).toEqual({
      salesInvoiceId: "inv-1",
      creditDate: "2026-12-25",
      amountMinor: "1000",
      reason: "Damaged",
      salesReturnId: "ret-1",
    })
  })

  it("omits the field entirely when there is no return, rather than sending null", () => {
    const body = creditNoteCreateBody(base)
    expect(body).toEqual({
      salesInvoiceId: "inv-1",
      creditDate: "2026-12-25",
      amountMinor: "1000",
      reason: "Damaged",
    })
    expect("salesReturnId" in body).toBe(false)
  })
})
