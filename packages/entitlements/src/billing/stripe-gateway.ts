import type { BillingProvider, ProviderEvent } from "./provider-port.js"
import type { GatewayFactory, GatewayContext } from "./gateway-factory.js"
import { hmacSha256Hex, timingSafeEqual } from "./crypto.js"

/**
 * Stripe adapter: hosted Checkout Session (one-off payment for an invoice), plain REST so it runs on
 * Workers without the SDK. Stripe needs a business in a supported country before live use, so this
 * stays off until the owner has an account and enables the row.
 *
 * Secrets (one JSON object): `secretKey` (sk_...), `webhookSecret` (whsec_...). Config: optional
 * `apiBase`, `toleranceSeconds` (default 300).
 *
 * Webhook: `Stripe-Signature: t=<unix>,v1=<hex>`; v1 is HMAC-SHA-256 of `<t>.<raw body>` with the
 * webhook secret. The session id is our session ref, so events find their payment by it.
 */

const API = "https://api.stripe.com"

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string }
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>

interface StripeEvent {
  id?: string
  type?: string
  created?: number
  data?: {
    object?: {
      id?: string
      amount_total?: number
      currency?: string
      payment_status?: string
    }
  }
}

export const createStripeGateway = (
  ctx: GatewayContext,
  fetchImpl: FetchLike = (u, i) => fetch(u, i),
  nowSeconds: () => number = () => Math.floor(Date.now() / 1000)
): BillingProvider => {
  const { secretKey = "", webhookSecret = "" } = ctx.secrets
  const api = String(ctx.config.apiBase ?? API).replace(/\/+$/, "")
  const tolerance = Number(ctx.config.toleranceSeconds ?? 300)

  return {
    code: "stripe",
    capabilities: { refund: false },
    async createCheckout(req) {
      if (!secretKey) throw new Error("STRIPE_NOT_CONFIGURED")
      if (!req.amountMinor || !req.invoiceId)
        throw new Error("STRIPE_AMOUNT_REQUIRED")
      const form = new URLSearchParams()
      form.set("mode", "payment")
      form.set("success_url", req.successUrl)
      form.set("cancel_url", req.cancelUrl)
      form.set("client_reference_id", req.invoiceId)
      form.set("line_items[0][quantity]", "1")
      form.set(
        "line_items[0][price_data][currency]",
        req.currency.toLowerCase()
      )
      form.set(
        "line_items[0][price_data][unit_amount]",
        String(req.amountMinor)
      )
      form.set(
        "line_items[0][price_data][product_data][name]",
        req.description ?? "Subscription"
      )
      if (req.buyer?.email) form.set("customer_email", req.buyer.email)
      const res = await fetchImpl(`${api}/v1/checkout/sessions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
          // Deterministic from the checkout itself: a retry for the same invoice and
          // amount replays the same Stripe session instead of opening a second one.
          "Idempotency-Key": `checkout-${req.invoiceId}-${req.amountMinor}`,
        },
        body: form.toString(),
      })
      if (!res.ok) throw new Error(`STRIPE_SESSION_${res.status}`)
      const s = (await res.json()) as { id?: string; url?: string }
      if (!s.id || !s.url) throw new Error("STRIPE_NO_SESSION")
      return { url: s.url, providerSessionRef: s.id }
    },
    async cancel() {
      // One-off checkouts have nothing to cancel on the gateway.
    },
    async refund() {
      throw new Error("STRIPE_REFUND_NOT_SUPPORTED")
    },
    async parseWebhook(rawBody, headers) {
      const header = headers["stripe-signature"] ?? ""
      const parts = header.split(",").map((p) => p.trim().split("="))
      const t = parts.find(([k]) => k === "t")?.[1]
      const v1s = parts.filter(([k]) => k === "v1").map(([, v]) => v ?? "")
      if (!webhookSecret || !t || v1s.length === 0)
        throw new Error("BAD_SIGNATURE")
      if (Math.abs(nowSeconds() - Number(t)) > tolerance)
        throw new Error("BAD_SIGNATURE")
      const expected = await hmacSha256Hex(webhookSecret, `${t}.${rawBody}`)
      if (!v1s.some((v) => timingSafeEqual(v, expected)))
        throw new Error("BAD_SIGNATURE")

      let ev: StripeEvent
      try {
        ev = JSON.parse(rawBody)
      } catch {
        throw new Error("BAD_PAYLOAD")
      }
      const obj = ev.data?.object
      if (!ev.id || !obj?.id) return []
      const base = {
        eventId: ev.id,
        providerPaymentRef: obj.id,
        occurredAt: new Date((ev.created ?? nowSeconds()) * 1000),
      }
      let out: ProviderEvent | null = null
      switch (ev.type) {
        case "checkout.session.completed":
          // Delayed methods complete the session before the money arrives.
          if (obj.payment_status === "paid")
            out = {
              type: "payment_succeeded",
              ...base,
              amountMinor: obj.amount_total,
              currency: obj.currency?.toUpperCase(),
            }
          break
        case "checkout.session.async_payment_succeeded":
          out = {
            type: "payment_succeeded",
            ...base,
            amountMinor: obj.amount_total,
            currency: obj.currency?.toUpperCase(),
          }
          break
        case "checkout.session.async_payment_failed":
        case "checkout.session.expired":
          out = { type: "payment_failed", ...base }
          break
      }
      return out ? [out] : []
    },
  }
}

export const stripeGatewayFactory: GatewayFactory = (ctx) =>
  createStripeGateway(ctx)
