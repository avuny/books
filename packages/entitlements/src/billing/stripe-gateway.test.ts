import { describe, expect, it } from "vitest"
import { hmacSha256Hex } from "./crypto.js"
import { createStripeGateway } from "./stripe-gateway.js"

const NOW = 1_800_000_000
const secrets = { secretKey: "sk_test_1", webhookSecret: "whsec_1" }
const gw = (f?: Parameters<typeof createStripeGateway>[1]) =>
  createStripeGateway(
    { code: "stripe", environment: "test", config: {}, secrets },
    f,
    () => NOW
  )
const event = (type: string, over: Record<string, unknown> = {}) =>
  JSON.stringify({
    id: "evt_1",
    type,
    created: NOW - 5,
    data: {
      object: {
        id: "cs_test_1",
        amount_total: 90000,
        currency: "egp",
        payment_status: "paid",
        ...over,
      },
    },
  })
const sign = async (raw: string, t = NOW, secret = "whsec_1") => ({
  "stripe-signature": `t=${t},v1=${await hmacSha256Hex(secret, `${t}.${raw}`)}`,
})

describe("stripe adapter", () => {
  it("creates a Checkout Session with form encoding", async () => {
    let seen: { url: string; body: URLSearchParams; auth: string } | null = null
    const g = gw(async (url, init) => {
      seen = {
        url,
        body: new URLSearchParams(init.body),
        auth: init.headers.Authorization ?? "",
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: "cs_test_1",
          url: "https://checkout.stripe.com/c/pay/cs_test_1",
        }),
      }
    })
    const s = await g.createCheckout({
      orgId: "o",
      planId: "p",
      priceRef: "",
      currency: "EGP",
      successUrl: "https://b/ok",
      cancelUrl: "https://b/no",
      invoiceId: "inv1",
      amountMinor: 90000,
      description: "Invoice INV-1",
    })
    expect(s).toEqual({
      url: "https://checkout.stripe.com/c/pay/cs_test_1",
      providerSessionRef: "cs_test_1",
    })
    expect(seen!.url).toBe("https://api.stripe.com/v1/checkout/sessions")
    expect(seen!.auth).toBe("Bearer sk_test_1")
    expect(seen!.body.get("mode")).toBe("payment")
    expect(seen!.body.get("line_items[0][price_data][unit_amount]")).toBe(
      "90000"
    )
    expect(seen!.body.get("line_items[0][price_data][currency]")).toBe("egp")
    expect(seen!.body.get("client_reference_id")).toBe("inv1")
  })

  it("sends a deterministic idempotency key: same invoice and amount, same key", async () => {
    const keys: string[] = []
    const g = gw(async (_url, init) => {
      keys.push(init.headers["Idempotency-Key"] ?? "")
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: "cs_test_1", url: "https://x" }),
      }
    })
    const req = {
      orgId: "o",
      planId: "p",
      priceRef: "",
      currency: "EGP",
      successUrl: "https://b/ok",
      cancelUrl: "https://b/no",
      invoiceId: "inv1",
      amountMinor: 90000,
    }
    await g.createCheckout(req)
    await g.createCheckout(req)
    expect(keys).toEqual(["checkout-inv1-90000", "checkout-inv1-90000"])
    expect(g.capabilities?.refund).toBe(false)
  })

  it("maps a paid completed session to payment_succeeded", async () => {
    const raw = event("checkout.session.completed")
    const events = await gw().parseWebhook(raw, await sign(raw))
    expect(events).toEqual([
      expect.objectContaining({
        type: "payment_succeeded",
        eventId: "evt_1",
        providerPaymentRef: "cs_test_1",
        amountMinor: 90000,
        currency: "EGP",
      }),
    ])
  })

  it("waits for delayed methods, and maps async failure and expiry", async () => {
    const unpaid = event("checkout.session.completed", {
      payment_status: "unpaid",
    })
    expect(await gw().parseWebhook(unpaid, await sign(unpaid))).toEqual([])
    const ok = event("checkout.session.async_payment_succeeded")
    expect((await gw().parseWebhook(ok, await sign(ok)))[0]).toMatchObject({
      type: "payment_succeeded",
    })
    for (const t of [
      "checkout.session.async_payment_failed",
      "checkout.session.expired",
    ]) {
      const raw = event(t)
      expect((await gw().parseWebhook(raw, await sign(raw)))[0]).toMatchObject({
        type: "payment_failed",
      })
    }
    const other = event("customer.created")
    expect(await gw().parseWebhook(other, await sign(other))).toEqual([])
  })

  it("rejects bad, missing, tampered and stale signatures", async () => {
    const raw = event("checkout.session.completed")
    await expect(gw().parseWebhook(raw, {})).rejects.toThrow("BAD_SIGNATURE")
    await expect(
      gw().parseWebhook(raw, await sign(raw, NOW, "whsec_other"))
    ).rejects.toThrow("BAD_SIGNATURE")
    await expect(
      gw().parseWebhook(raw.replace("90000", "1"), await sign(raw))
    ).rejects.toThrow("BAD_SIGNATURE")
    await expect(
      gw().parseWebhook(raw, await sign(raw, NOW - 3600))
    ).rejects.toThrow("BAD_SIGNATURE")
  })
})
