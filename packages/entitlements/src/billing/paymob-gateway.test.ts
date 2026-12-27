import { describe, expect, it, vi } from "vitest"
import {
  createPaymobGateway,
  hmacSha512Hex,
  paymobSignedString,
} from "./paymob-gateway.js"

const secrets = { secretKey: "sk_test", publicKey: "pk_test", hmacSecret: "hm" }
const config = { integrationIds: [123], webhookBaseUrl: "https://plat.example" }
const gw = (fetchImpl?: Parameters<typeof createPaymobGateway>[1]) =>
  createPaymobGateway(
    { code: "paymob", environment: "test", config, secrets },
    fetchImpl
  )

const obj = (over: Record<string, unknown> = {}) => ({
  id: 9001,
  amount_cents: 90000,
  created_at: "2026-11-30T01:00:00.000000",
  currency: "EGP",
  error_occured: false,
  has_parent_transaction: false,
  integration_id: 123,
  is_3d_secure: true,
  is_auth: false,
  is_capture: false,
  is_refunded: false,
  is_standalone_payment: true,
  is_voided: false,
  order: { id: 777, merchant_order_id: "inv-abc-1" },
  owner: 55,
  pending: false,
  source_data: { pan: "2346", sub_type: "MasterCard", type: "card" },
  success: true,
  ...over,
})
const signedCallback = async (
  o: ReturnType<typeof obj>,
  type = "TRANSACTION"
) => ({
  raw: JSON.stringify({ type, obj: o }),
  headers: {
    "x-webhook-query-hmac": await hmacSha512Hex("hm", paymobSignedString(o)),
  },
})

describe("paymob adapter", () => {
  it("builds the signed string in the documented order", () => {
    expect(paymobSignedString(obj())).toBe(
      "900002026-11-30T01:00:00.000000EGPfalsefalse9001123truefalsefalsefalsetruefalse77755false2346MasterCardcardtrue"
    )
  })

  it("opens an intention and returns the unified checkout link", async () => {
    let seen: {
      url: string
      body: Record<string, unknown>
      auth: string
    } | null = null
    const g = gw(async (url, init) => {
      seen = {
        url,
        body: JSON.parse(init.body),
        auth: init.headers.Authorization ?? "",
      }
      return {
        ok: true,
        status: 201,
        json: async () => ({ client_secret: "cs_1" }),
      }
    })
    const s = await g.createCheckout({
      orgId: "o",
      planId: "p",
      priceRef: "",
      currency: "EGP",
      successUrl: "https://books.example/billing?paid=1",
      cancelUrl: "https://books.example/billing",
      invoiceId: "abc",
      amountMinor: 90000,
      buyer: { name: "Sara Ali", email: "s@x.io", country: "SA" },
    })
    expect(seen!.url).toBe("https://accept.paymob.com/v1/intention/")
    expect(seen!.auth).toBe("Token sk_test")
    expect(seen!.body).toMatchObject({
      amount: 90000,
      currency: "EGP",
      payment_methods: [123],
      notification_url: "https://plat.example/api/webhooks/paymob",
      special_reference: s.providerSessionRef,
    })
    expect(s.url).toBe(
      "https://accept.paymob.com/unifiedcheckout/?publicKey=pk_test&clientSecret=cs_1"
    )
    expect(s.providerSessionRef).toMatch(/^inv-abc-/)
    // Country comes from the buyer's billing data, never hardcoded.
    expect(
      (seen!.body.billing_data as Record<string, unknown>).country
    ).toBe("SA")
    expect(g.capabilities?.refund).toBe(false)
  })

  it("fails clearly when not configured or the gateway errors", async () => {
    const bare = createPaymobGateway({
      code: "paymob",
      environment: "test",
      config: {},
      secrets: {},
    })
    await expect(
      bare.createCheckout({
        orgId: "o",
        planId: "p",
        priceRef: "",
        currency: "EGP",
        successUrl: "",
        cancelUrl: "",
        invoiceId: "i",
        amountMinor: 1,
      })
    ).rejects.toThrow("PAYMOB_NOT_CONFIGURED")
    const bad = gw(async () => ({
      ok: false,
      status: 400,
      json: async () => ({}),
    }))
    await expect(
      bad.createCheckout({
        orgId: "o",
        planId: "p",
        priceRef: "",
        currency: "EGP",
        successUrl: "",
        cancelUrl: "",
        invoiceId: "i",
        amountMinor: 1,
      })
    ).rejects.toThrow("PAYMOB_INTENTION_400")
  })

  it("turns a signed success callback into a payment_succeeded event", async () => {
    const { raw, headers } = await signedCallback(obj())
    const events = await gw().parseWebhook(raw, headers)
    expect(events).toEqual([
      expect.objectContaining({
        type: "payment_succeeded",
        eventId: "txn_9001",
        providerPaymentRef: "inv-abc-1",
        amountMinor: 90000,
        currency: "EGP",
      }),
    ])
  })

  it("maps failure, and ignores pending and other types", async () => {
    const fail = await signedCallback(obj({ success: false }))
    expect((await gw().parseWebhook(fail.raw, fail.headers))[0]).toMatchObject({
      type: "payment_failed",
    })
    const pending = await signedCallback(obj({ pending: true }))
    expect(await gw().parseWebhook(pending.raw, pending.headers)).toEqual([])
    const other = await signedCallback(obj(), "TOKEN")
    expect(await gw().parseWebhook(other.raw, other.headers)).toEqual([])
  })

  it("handles a refunded callback as a refund_succeeded money record", async () => {
    const c = await signedCallback(obj({ is_refunded: true }))
    const events = await gw().parseWebhook(c.raw, c.headers)
    expect(events).toEqual([
      expect.objectContaining({
        type: "refund_succeeded",
        // Distinct from the payment's `txn_9001`, or ingestion drops it as a duplicate.
        eventId: "txn_9001_refund",
        providerPaymentRef: "inv-abc-1",
        amountMinor: 90000,
        currency: "EGP",
      }),
    ])
  })

  it("logs a voided callback instead of silently dropping it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const c = await signedCallback(obj({ is_voided: true }))
      expect(await gw().parseWebhook(c.raw, c.headers)).toEqual([])
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining("txn_9001")
      )
    } finally {
      warn.mockRestore()
    }
  })

  it("rejects tampered, unsigned and wrongly signed callbacks", async () => {
    const { raw, headers } = await signedCallback(obj())
    const tampered = raw.replace('"success":true', '"success":false')
    await expect(gw().parseWebhook(tampered, headers)).rejects.toThrow(
      "BAD_SIGNATURE"
    )
    await expect(gw().parseWebhook(raw, {})).rejects.toThrow("BAD_SIGNATURE")
    await expect(
      gw().parseWebhook(raw, { "x-webhook-query-hmac": "00" })
    ).rejects.toThrow("BAD_SIGNATURE")
  })
})
