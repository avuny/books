import { describe, expect, it } from "vitest"
import { redactPayload } from "./platform-payment.service.js"

describe("redactPayload (PA-R11)", () => {
  it("hides secret-looking keys at any depth and keeps the rest", () => {
    expect(
      redactPayload({
        type: "payment_succeeded",
        providerPaymentRef: "cs_1",
        signature: "abc",
        nested: [{ apiKey: "k", amountMinor: 5 }, { hmac: "h" }],
      })
    ).toEqual({
      type: "payment_succeeded",
      providerPaymentRef: "cs_1",
      signature: "[redacted]",
      nested: [
        { apiKey: "[redacted]", amountMinor: 5 },
        { hmac: "[redacted]" },
      ],
    })
  })

  it("cuts a long third-party string so the ledger view stays readable", () => {
    const long = "x".repeat(1000)
    expect(redactPayload({ reason: long })).toEqual({
      reason: `${"x".repeat(299)}…`,
    })
    expect(redactPayload({ short: "card_declined" })).toEqual({
      short: "card_declined",
    })
  })
})
