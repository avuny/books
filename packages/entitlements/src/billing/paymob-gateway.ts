import type { BillingProvider, ProviderEvent } from "./provider-port.js"
import type { GatewayContext, GatewayFactory } from "./gateway-factory.js"
import { timingSafeEqual } from "./crypto.js"

/**
 * Paymob adapter (Intention API plus Unified Checkout), per PROVIDER-SPIKE.md.
 *
 * Config (admin app, non-secret): `integrationIds` (numbers or method names), `webhookBaseUrl` (the
 * platform Worker origin, where Paymob posts callbacks), optional `baseUrl` (default Egypt),
 * optional `fallbackPhone`. Secrets (Worker secret named by `secretRef`, one JSON object):
 * `secretKey`, `publicKey`, `hmacSecret`. Test or live is decided by which keys and integration ids
 * the row holds, since Paymob uses the same URL for both.
 *
 * We correlate by `special_reference`, which we generate and return as the session ref. Paymob echoes
 * it back as `order.merchant_order_id` in the transaction callback.
 *
 * Callbacks are signed with HMAC-SHA-512 over 20 transaction fields (not the raw body). The `hmac`
 * query parameter reaches the adapter as the `x-webhook-query-hmac` header, set by the webhook route.
 */

const DEFAULT_BASE = "https://accept.paymob.com"

const hexOf = (buf: ArrayBuffer) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("")

export async function hmacSha512Hex(
  secret: string,
  data: string
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"]
  )
  return hexOf(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data))
  )
}

interface PaymobObj {
  id?: number | string
  amount_cents?: number
  currency?: string
  created_at?: string
  success?: boolean
  pending?: boolean
  is_refunded?: boolean
  is_voided?: boolean
  order?: { id?: number | string; merchant_order_id?: string | null }
  source_data?: { pan?: unknown; sub_type?: unknown; type?: unknown }
  [k: string]: unknown
}

/** The documented concatenation order. Values render as Paymob renders them ("true", digits, text). */
export const paymobSignedString = (o: PaymobObj): string => {
  const s = o.source_data ?? {}
  return [
    o.amount_cents,
    o.created_at,
    o.currency,
    o.error_occured,
    o.has_parent_transaction,
    o.id,
    o.integration_id,
    o.is_3d_secure,
    o.is_auth,
    o.is_capture,
    o.is_refunded,
    o.is_standalone_payment,
    o.is_voided,
    o.order?.id,
    o.owner,
    o.pending,
    s.pan,
    s.sub_type,
    s.type,
    o.success,
  ]
    .map((v) => (v === undefined || v === null ? "" : String(v)))
    .join("")
}

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string }
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>

export const createPaymobGateway = (
  ctx: GatewayContext,
  fetchImpl: FetchLike = (u, i) => fetch(u, i)
): BillingProvider => {
  const { secretKey = "", publicKey = "", hmacSecret = "" } = ctx.secrets
  const base = String(ctx.config.baseUrl ?? DEFAULT_BASE).replace(/\/+$/, "")
  const webhookBase = String(ctx.config.webhookBaseUrl ?? "").replace(
    /\/+$/,
    ""
  )
  const ids = Array.isArray(ctx.config.integrationIds)
    ? (ctx.config.integrationIds as (string | number)[])
    : []

  return {
    code: "paymob",
    // No refund endpoint is wired for this adapter; say so up front instead of
    // letting a caller discover it from a throw at refund time.
    capabilities: { refund: false },
    async createCheckout(req) {
      if (!secretKey || !publicKey || ids.length === 0 || !webhookBase)
        throw new Error("PAYMOB_NOT_CONFIGURED")
      if (!req.amountMinor || !req.invoiceId)
        throw new Error("PAYMOB_AMOUNT_REQUIRED")
      const ref = `inv-${req.invoiceId}-${Date.now().toString(36)}`
      const [first = "NA", ...rest] = (req.buyer?.name ?? "")
        .trim()
        .split(/\s+/)
      const res = await fetchImpl(`${base}/v1/intention/`, {
        method: "POST",
        headers: {
          Authorization: `Token ${secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: req.amountMinor,
          currency: req.currency,
          payment_methods: ids,
          items: [
            {
              name: req.description ?? "Subscription",
              amount: req.amountMinor,
              quantity: 1,
            },
          ],
          billing_data: {
            first_name: first || "NA",
            last_name: rest.join(" ") || "NA",
            email: req.buyer?.email ?? "NA",
            phone_number:
              req.buyer?.phone ?? String(ctx.config.fallbackPhone ?? "NA"),
            // The buyer's billing country, never a hardcoded one. "NA" only when
            // the caller has no country on record, like the other billing fields.
            country: req.buyer?.country ?? "NA",
          },
          special_reference: ref,
          notification_url: `${webhookBase}/api/webhooks/paymob`,
          redirection_url: req.successUrl,
        }),
      })
      if (!res.ok) throw new Error(`PAYMOB_INTENTION_${res.status}`)
      const body = (await res.json()) as { client_secret?: string }
      if (!body.client_secret) throw new Error("PAYMOB_NO_CLIENT_SECRET")
      const url =
        `${base}/unifiedcheckout/?publicKey=${encodeURIComponent(publicKey)}` +
        `&clientSecret=${encodeURIComponent(body.client_secret)}`
      return { url, providerSessionRef: ref }
    },
    async cancel() {
      // One-off checkouts have nothing to cancel on the gateway.
    },
    async refund() {
      throw new Error("PAYMOB_REFUND_NOT_SUPPORTED")
    },
    async parseWebhook(rawBody, headers) {
      const given = headers["x-webhook-query-hmac"] ?? ""
      let body: { type?: string; obj?: PaymobObj }
      try {
        body = JSON.parse(rawBody)
      } catch {
        throw new Error("BAD_PAYLOAD")
      }
      const obj = body.obj
      if (!hmacSecret || !obj || !given) throw new Error("BAD_SIGNATURE")
      const expected = await hmacSha512Hex(hmacSecret, paymobSignedString(obj))
      if (!timingSafeEqual(given.toLowerCase(), expected))
        throw new Error("BAD_SIGNATURE")

      // Only card and wallet transactions we started count as payments. Pending is not
      // a payment yet; refunds and voids are handled below, never silently dropped.
      if (body.type !== "TRANSACTION" || obj.pending) return []
      const ref = obj.order?.merchant_order_id
      if (!ref || obj.id === undefined) return []
      const base = {
        eventId: `txn_${obj.id}`,
        providerPaymentRef: ref,
        occurredAt: obj.created_at ? new Date(obj.created_at) : new Date(),
      }
      if (obj.is_refunded) {
        // A refund is a money record: ingestion records it against the payment
        // (S6-03), subscription state is not moved by it. Its event id carries a
        // `_refund` suffix so it cannot collide with the payment event on the
        // same transaction, which the ledger would drop as a duplicate.
        return [
          {
            type: "refund_succeeded",
            ...base,
            eventId: `txn_${obj.id}_refund`,
            amountMinor: obj.amount_cents ?? 0,
            currency: obj.currency ?? "",
          },
        ]
      }
      if (obj.is_voided) {
        // No normalized void event exists; log it with its references so the void
        // is visible in the Worker log instead of vanishing.
        console.warn(
          `paymob voided transaction txn_${obj.id} for ${ref} ignored: no payment to settle`
        )
        return []
      }
      const ev: ProviderEvent = obj.success
        ? {
            type: "payment_succeeded",
            ...base,
            amountMinor: obj.amount_cents,
            currency: obj.currency,
          }
        : { type: "payment_failed", ...base }
      return [ev]
    },
  }
}

export const paymobGatewayFactory: GatewayFactory = (ctx) =>
  createPaymobGateway(ctx)
