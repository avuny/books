// The webhook amount check (#2138, BKS-09): a smaller payment must not settle an invoice in full.
//
// The bug these cover: `apply()` confirmed the payment without ever reading the amount the gateway
// reported, and the only currency check compared the payment row to the invoice it was copied from,
// so it could never fail. A one-pound payment settled a full-price invoice and activated the plan.
import { describe, expect, it } from "vitest"
import { checkProviderCollection } from "./invoices.js"

const payment = { amountMinor: 90_000, currency: "EGP" }
const invoice = { currency: "EGP" }

describe("checkProviderCollection", () => {
  it("accepts an exact match", () => {
    expect(
      checkProviderCollection(
        { amountMinor: 90_000, currency: "EGP" },
        payment,
        invoice
      )
    ).toEqual({ ok: true })
  })

  it("refuses a smaller amount", () => {
    expect(
      checkProviderCollection({ amountMinor: 1, currency: "EGP" }, payment, invoice)
    ).toEqual({ ok: false, code: "PAYMENT_AMOUNT_MISMATCH" })
  })

  it("refuses a larger amount too: overpayment is a refund question, not a settlement", () => {
    expect(
      checkProviderCollection(
        { amountMinor: 90_001, currency: "EGP" },
        payment,
        invoice
      )
    ).toEqual({ ok: false, code: "PAYMENT_AMOUNT_MISMATCH" })
  })

  it("refuses the wrong currency even when the amount matches", () => {
    expect(
      checkProviderCollection(
        { amountMinor: 90_000, currency: "USD" },
        payment,
        invoice
      )
    ).toEqual({ ok: false, code: "PAYMENT_CURRENCY_MISMATCH" })
  })

  it("says nothing about a field the gateway did not report", () => {
    // Absence is not evidence either way; `apply()` is what refuses an unreported amount.
    expect(checkProviderCollection({}, payment, invoice)).toEqual({ ok: true })
    expect(
      checkProviderCollection({ amountMinor: 90_000 }, payment, invoice)
    ).toEqual({ ok: true })
  })
})
