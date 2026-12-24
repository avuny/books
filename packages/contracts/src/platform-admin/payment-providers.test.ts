import { describe, expect, it } from "vitest"
import {
  CreatePaymentProviderSchema,
  GATEWAY_CONFIG_MAX_BYTES,
  GATEWAY_CONFIG_MAX_DEPTH,
  UpdatePaymentProviderSchema,
  findGatewayConfigProblem,
  maskGatewayConfig,
} from "./payment-providers.js"

const base = { code: "paymob", name: "Paymob" }
const create = (extra: Record<string, unknown>) => CreatePaymentProviderSchema.safeParse({ ...base, ...extra })

describe("payment provider secretRef (issue #196)", () => {
  it("accepts an environment variable name or null", () => {
    expect(create({ secretRef: "PAYMOB_LIVE" }).success).toBe(true)
    expect(create({ secretRef: null }).success).toBe(true)
    expect(create({}).success).toBe(true)
  })

  it("rejects a pasted API key, a lowercase name, spaces and a too short or too long name", () => {
    for (const bad of [
      ["sk", "live", "abcdefghijklmnopqrstuvwx"].join("_"),
      "paymob_live",
      "PAYMOB LIVE",
      "AB",
      "A".repeat(65),
      "1PAYMOB",
      "postgres://user:pass@host/db",
    ]) {
      expect(create({ secretRef: bad }).success, bad).toBe(false)
    }
  })

  it("rejects the platform's own secrets so a gateway cannot point at them", () => {
    for (const reserved of [
      "DATABASE_URL",
      "PLATFORM_AUTH_TICKET_SECRET",
      "PLATFORM_TOTP_ENC_KEY",
      "RESEND_API_KEY",
      "NEON_API_KEY",
      "BILLING_MODE",
      "ACCESS_TOKEN_SECRET",
      "AUDIT_HMAC_SECRET",
      "OTP_SECRET",
      "VERIFICATION_TOKEN_SECRET",
      "EMAIL_PASS",
      "STORAGE_SECRET_KEY",
      "WHATSAPP_API_TOKEN",
    ]) {
      expect(create({ secretRef: reserved }).success, reserved).toBe(false)
    }
  })

  it("applies the same rule on update", () => {
    expect(UpdatePaymentProviderSchema.safeParse({ secretRef: "STRIPE_TEST" }).success).toBe(true)
    expect(UpdatePaymentProviderSchema.safeParse({ secretRef: "sk_test_abc123abc123abc123" }).success).toBe(false)
    expect(UpdatePaymentProviderSchema.safeParse({ secretRef: "DATABASE_URL" }).success).toBe(false)
  })
})

describe("payment provider config (issue #196)", () => {
  it("accepts the documented Paymob config", () => {
    const config = {
      integrationIds: [123456],
      webhookBaseUrl: "https://platform.example.com",
      baseUrl: "https://accept.paymob.com",
      fallbackPhone: "+201000000000",
    }
    expect(create({ config }).success).toBe(true)
  })

  it("rejects credential-like keys at any depth", () => {
    expect(create({ config: { apiKey: "x" } }).success).toBe(false)
    expect(create({ config: { webhookSecret: "x" } }).success).toBe(false)
    expect(create({ config: { auth: { password: "x" } } }).success).toBe(false)
    expect(create({ config: { list: [{ privateKey: "x" }] } }).success).toBe(false)
    expect(create({ config: { Authorization: "x" } }).success).toBe(false)
  })

  it("rejects credential-shaped values under an innocent key", () => {
    expect(create({ config: { note: ["sk", "live", "abcdefghijklmnopqrstuvwx"].join("_") } }).success).toBe(false)
    expect(create({ config: { note: "-----BEGIN PRIVATE KEY-----" } }).success).toBe(false)
    expect(create({ config: { note: "AKIAIOSFODNN7EXAMPLE" } }).success).toBe(false)
    expect(create({ config: { note: "a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0" } }).success).toBe(false)
    expect(create({ config: { note: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.abcdefghijk" } }).success).toBe(false)
  })

  it("rejects an oversized, too deep or too wide config", () => {
    expect(create({ config: { text: "x ".repeat(GATEWAY_CONFIG_MAX_BYTES) } }).success).toBe(false)
    let deep: Record<string, unknown> = { leaf: 1 }
    for (let i = 0; i < GATEWAY_CONFIG_MAX_DEPTH + 1; i++) deep = { nested: deep }
    expect(create({ config: deep }).success).toBe(false)
    const wide = Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`k${i}`, i]))
    expect(create({ config: wide }).success).toBe(false)
    expect(findGatewayConfigProblem({ "bad key": 1 })).toMatch(/not a valid key/)
  })

  it("masks credential-like values on read, at any depth, and leaves the rest", () => {
    const masked = maskGatewayConfig({
      baseUrl: "https://accept.paymob.com",
      apiKey: "abc",
      nested: { hmacSecret: "def", ok: 1 },
      list: [{ token: "ghi", id: 2 }],
    })
    expect(masked).toEqual({
      baseUrl: "https://accept.paymob.com",
      apiKey: "***",
      nested: { hmacSecret: "***", ok: 1 },
      list: [{ token: "***", id: 2 }],
    })
  })

  it("masks credential-shaped values under innocuous keys on read (issue #1487)", () => {
    const providerKey = ["sk", "live", "abcdefghijklmnopqrstuvwx"].join("_")
    const masked = maskGatewayConfig({
      baseUrl: providerKey,
      note: "-----BEGIN PRIVATE KEY-----",
      nested: { endpoint: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.abcdefghijk" },
      list: [{ label: "a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0" }],
      webhookBaseUrl: "https://platform.example.com",
      fallbackPhone: "+201000000000",
      integrationIds: [123456],
    })
    expect(masked).toEqual({
      baseUrl: "***",
      note: "***",
      nested: { endpoint: "***" },
      list: [{ label: "***" }],
      webhookBaseUrl: "https://platform.example.com",
      fallbackPhone: "+201000000000",
      integrationIds: [123456],
    })
  })
})
