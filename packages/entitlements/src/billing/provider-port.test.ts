import { describe, expect, it } from "vitest"
import {
  BillingProviderRegistry,
  providerMatches,
  type BillingProvider,
  type ProviderRow,
} from "./provider-port.js"

const adapter = (code: string): BillingProvider => ({
  code,
  createCheckout: async () => ({ url: "u", providerSessionRef: "s" }),
  cancel: async () => {},
  refund: async () => ({ providerRefundRef: "r" }),
  parseWebhook: async () => [],
})
const row = (over: Partial<ProviderRow>): ProviderRow => ({
  code: "paymob",
  environment: "test",
  isEnabled: true,
  sort: 0,
  countries: [],
  currencies: [],
  ...over,
})

describe("provider registry (Q25)", () => {
  it("treats empty country and currency lists as all", () => {
    expect(providerMatches(row({}), {})).toBe(true)
    expect(providerMatches(row({ countries: ["EG"] }), { country: "EG" })).toBe(
      true
    )
    expect(providerMatches(row({ countries: ["EG"] }), { country: "SA" })).toBe(
      false
    )
    expect(providerMatches(row({ currencies: ["EGP"] }), {})).toBe(false)
    expect(providerMatches(row({ isEnabled: false }), {})).toBe(false)
  })

  it("lists enabled gateways in admin order, only those with an adapter", () => {
    const reg = new BillingProviderRegistry()
      .register(adapter("paymob"))
      .register(adapter("stripe"))
    const rows = [
      row({ code: "stripe", sort: 2, currencies: ["USD"] }),
      row({ code: "paymob", sort: 1, currencies: ["EGP", "USD"] }),
      row({ code: "fawry", sort: 0 }),
      row({ code: "manual", sort: 3, environment: "live" }),
    ]
    expect(
      reg.enabled(rows, "test", { currency: "USD" }).map((a) => a.code)
    ).toEqual(["paymob", "stripe"])
    expect(
      reg.enabled(rows, "test", { currency: "EGP" }).map((a) => a.code)
    ).toEqual(["paymob"])
  })

  it("refuses a duplicate adapter code", () => {
    const reg = new BillingProviderRegistry().register(adapter("paymob"))
    expect(() => reg.register(adapter("paymob"))).toThrow()
  })
})
