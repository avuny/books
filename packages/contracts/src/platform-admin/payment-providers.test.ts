import { describe, expect, it } from "vitest"
import {
  CreatePaymentProviderSchema,
  UpdatePaymentProviderSchema,
  maskPaymentConfig,
} from "./payment-providers.js"

const base = { code: "paymob", name: "Paymob" }

describe("payment provider input safeguards (#196)", () => {
  it("accepts a secret name and plain config", () => {
    const r = CreatePaymentProviderSchema.safeParse({
      ...base,
      secretRef: "PAYMOB_TEST",
      config: { integrationIds: [1, 2], webhookBaseUrl: "https://x.example" },
    })
    expect(r.success).toBe(true)
  })

  it.each([
    "sk_live_51HabcDEF",
    "pasted key with spaces",
    "lowercase_name",
    "AB",
    "DATABASE_URL",
    "PLATFORM_TOTP_ENC_KEY",
    "PLATFORM_ANYTHING",
    "A".repeat(65),
  ])("rejects secretRef %s", (secretRef) => {
    expect(
      CreatePaymentProviderSchema.safeParse({ ...base, secretRef }).success
    ).toBe(false)
    expect(UpdatePaymentProviderSchema.safeParse({ secretRef }).success).toBe(
      false
    )
  })

  it("rejects credential-like keys at any depth", () => {
    for (const config of [
      { apiKey: "x" },
      { a: { b: { hmacSecret: "x" } } },
      { list: [{ token: "x" }] },
      { Password: "x" },
    ])
      expect(
        CreatePaymentProviderSchema.safeParse({ ...base, config }).success
      ).toBe(false)
  })

  it("rejects deep and oversized config", () => {
    const deep = { a: { b: { c: { d: 1 } } } }
    expect(
      CreatePaymentProviderSchema.safeParse({ ...base, config: deep }).success
    ).toBe(false)
    const big = { note: "x".repeat(5000) }
    expect(
      CreatePaymentProviderSchema.safeParse({ ...base, config: big }).success
    ).toBe(false)
    const many = Object.fromEntries(
      Array.from({ length: 50 }, (_, i) => [`k${i}`, i])
    )
    expect(
      UpdatePaymentProviderSchema.safeParse({ config: many }).success
    ).toBe(false)
  })

  it("masks credential-like values", () => {
    expect(
      maskPaymentConfig({ apiKey: "s", ok: 1, n: [{ token: "t" }] })
    ).toEqual({
      apiKey: "***",
      ok: 1,
      n: [{ token: "***" }],
    })
  })
})
