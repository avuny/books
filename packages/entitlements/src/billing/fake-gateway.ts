import type {
  BillingProvider,
  CheckoutRequest,
  ProviderEvent,
} from "./provider-port.js"
import type { GatewayFactory } from "./gateway-factory.js"
import { hmacSha256Hex, timingSafeEqual } from "./crypto.js"

interface FakeBody {
  eventId: string
  type: "payment_succeeded" | "payment_failed"
  paymentRef: string
  occurredAt: string
  /** What the pretend gateway collected. A real one reports this, and settlement now requires it. */
  amountMinor?: number
  currency?: string
}

/**
 * A pretend gateway for tests and demos. Checkout returns a link, and its webhook is a JSON body
 * signed with `x-fake-signature` (HMAC-SHA-256 of the raw body with the `webhookSecret` secret).
 * It exercises the full path (route, signature, ledger, settlement) with no real gateway.
 */
export const fakeGatewayFactory: GatewayFactory = ({ secrets }) => {
  const secret = secrets.webhookSecret ?? ""
  const provider: BillingProvider = {
    code: "fake",
    capabilities: { refund: true },
    async createCheckout(req: CheckoutRequest) {
      const ref = `fake_${req.invoiceId ?? req.orgId}_${Date.now().toString(36)}`
      return {
        url: `https://fake-gateway.invalid/pay/${ref}`,
        providerSessionRef: ref,
      }
    },
    async cancel() {},
    async refund(req) {
      return { providerRefundRef: `fake_refund_${req.idempotencyKey}` }
    },
    async parseWebhook(rawBody, headers) {
      const sig = headers["x-fake-signature"] ?? ""
      if (
        !secret ||
        !timingSafeEqual(sig, await hmacSha256Hex(secret, rawBody))
      )
        throw new Error("BAD_SIGNATURE")
      const b = JSON.parse(rawBody) as FakeBody
      const base = {
        eventId: b.eventId,
        providerPaymentRef: b.paymentRef,
        occurredAt: new Date(b.occurredAt),
      }
      const ev: ProviderEvent =
        b.type === "payment_succeeded"
          ? {
              type: "payment_succeeded",
              ...base,
              ...(b.amountMinor === undefined
                ? {}
                : { amountMinor: b.amountMinor }),
              ...(b.currency === undefined ? {} : { currency: b.currency }),
            }
          : { type: "payment_failed", ...base }
      return [ev]
    },
  }
  return provider
}
