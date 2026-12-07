import { describe, expect, it } from "vitest"
import { PaymentMethodErrorCode } from "./errors.js"
import {
  isPaymentMethodKey,
  paymentMethodDirectionCovers,
  paymentMethodIneligibilityReason,
  resolveLegacyMethod,
  type PaymentMethodFacts,
} from "./rules.js"

const method = (overrides: Partial<PaymentMethodFacts> = {}): PaymentMethodFacts => ({
  enabled: true,
  direction: "both",
  channels: ["pos", "web", "back_office", "portal"],
  legacyMethod: null,
  ...overrides,
})

describe("payment method keys", () => {
  it("accepts pack and custom slugs", () => {
    expect(isPaymentMethodKey("cash")).toBe(true)
    expect(isPaymentMethodKey("instapay")).toBe(true)
    expect(isPaymentMethodKey("fawry_reference")).toBe(true)
    expect(isPaymentMethodKey("meeza-card")).toBe(true)
  })

  it("rejects values that are not stable slugs", () => {
    expect(isPaymentMethodKey("Cash")).toBe(false)
    expect(isPaymentMethodKey("cash on delivery")).toBe(false)
    expect(isPaymentMethodKey("")).toBe(false)
    expect(isPaymentMethodKey("9lives")).toBe(false)
    expect(isPaymentMethodKey("a".repeat(65))).toBe(false)
  })
})

describe("direction coverage", () => {
  it("both covers either movement, a single direction covers only itself", () => {
    expect(paymentMethodDirectionCovers("both", "in")).toBe(true)
    expect(paymentMethodDirectionCovers("both", "out")).toBe(true)
    expect(paymentMethodDirectionCovers("in", "in")).toBe(true)
    expect(paymentMethodDirectionCovers("in", "out")).toBe(false)
    expect(paymentMethodDirectionCovers("out", "in")).toBe(false)
  })
})

describe("new-use eligibility", () => {
  it("allows an enabled method matching direction and channel", () => {
    expect(
      paymentMethodIneligibilityReason(method(), { movement: "in", channel: "pos" }),
    ).toBeNull()
  })

  it("refuses a disabled method before any other check", () => {
    expect(
      paymentMethodIneligibilityReason(method({ enabled: false, direction: "out" }), {
        movement: "in",
        channel: "pos",
      }),
    ).toBe(PaymentMethodErrorCode.PAYMENT_METHOD_DISABLED)
  })

  it("refuses the wrong direction, then the wrong channel", () => {
    expect(
      paymentMethodIneligibilityReason(method({ direction: "out" }), {
        movement: "in",
        channel: "pos",
      }),
    ).toBe(PaymentMethodErrorCode.PAYMENT_METHOD_DIRECTION_UNSUPPORTED)
    expect(
      paymentMethodIneligibilityReason(method({ channels: ["web"] }), {
        movement: "in",
        channel: "pos",
      }),
    ).toBe(PaymentMethodErrorCode.PAYMENT_METHOD_CHANNEL_UNSUPPORTED)
  })
})

describe("legacy projection", () => {
  it("returns the configured projection", () => {
    expect(resolveLegacyMethod(method({ legacyMethod: "cash" }))).toEqual({
      ok: true,
      legacyMethod: "cash",
    })
    expect(resolveLegacyMethod(method({ legacyMethod: "bank" }))).toEqual({
      ok: true,
      legacyMethod: "bank",
    })
  })

  it("refuses a method with no configured projection instead of guessing bank", () => {
    expect(resolveLegacyMethod(method({ legacyMethod: null }))).toEqual({
      ok: false,
      code: PaymentMethodErrorCode.PAYMENT_METHOD_NO_LEGACY_EQUIVALENT,
    })
  })
})
