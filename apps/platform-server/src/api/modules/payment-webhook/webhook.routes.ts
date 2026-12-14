import { Hono } from "hono"
import {
  gatewayFactories,
  ingestProviderEvent,
  resolveGateway,
  type ProviderEvent,
} from "@avuny/entitlements"
import { config } from "../../config.js"
import { db } from "../../db.js"

const headersToRecord = (h: Headers): Record<string, string> => {
  const out: Record<string, string> = {}
  h.forEach((v, k) => {
    out[k.toLowerCase()] = v
  })
  return out
}

/**
 * Gateway callbacks. Public by design: the gateway cannot log in, so authenticity comes from the
 * adapter verifying the signature over the raw body. Deliberately not in the OpenAPI document and
 * not covered by the admin permission inventory. Responses carry no detail beyond the status.
 */
export const paymentWebhookRoutes = new Hono().post(
  "/webhooks/:provider",
  async (c) => {
    const code = c.req.param("provider")
    const raw = await c.req.text()
    const resolved = await resolveGateway(
      db,
      process.env,
      gatewayFactories,
      code,
      config.BILLING_MODE
    )
    if (!resolved.ok) return c.json({ received: false }, 404)

    let events: ProviderEvent[]
    try {
      events = await resolved.provider.parseWebhook(raw, {
        ...headersToRecord(c.req.raw.headers),
        // Paymob signs by query string. Always set from the URL so a client header cannot pose as it.
        "x-webhook-query-hmac": c.req.query("hmac"),
      })
    } catch {
      return c.json({ received: false }, 400)
    }

    // One transaction per event so a failing event never loses the others.
    for (const event of events) {
      await db.transaction((tx) => ingestProviderEvent(tx, code, event))
    }
    return c.json({ received: true })
  }
)
