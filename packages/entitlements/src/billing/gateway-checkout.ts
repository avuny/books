import { and, eq } from "drizzle-orm"
import { invoices, payments, type DB, type Tx } from "@avuny/db"
import type { BillingProvider } from "./provider-port.js"
import { createTransferCheckout, type CheckoutInterval } from "./checkout.js"

type Exec = DB | Tx

export type GatewayCheckoutResult =
  | { ok: true; invoiceId: string; redirectUrl: string; paymentId: string }
  | {
      ok: false
      code: "PLAN_NOT_FOUND" | "PLAN_NOT_PURCHASABLE" | "PRICE_NOT_FOUND"
    }

/**
 * Pay for a plan through a redirect gateway. Same invoice as a bank transfer (one open invoice per
 * plan), then the adapter opens a hosted checkout for that invoice's amount and we record a pending
 * payment under the session ref. Access starts later, when the gateway's webhook confirms it (Q25b).
 */
export async function createGatewayCheckout(
  tx: Exec,
  adapter: BillingProvider,
  o: {
    orgId: string
    planId: string
    currency: string
    interval: CheckoutInterval
    successUrl: string
    cancelUrl: string
    buyer?: { name?: string; email?: string; phone?: string; country?: string }
    now?: Date
  }
): Promise<GatewayCheckoutResult> {
  const inv = await createTransferCheckout(tx, o)
  if (!inv.ok) return inv
  const [row] = await tx
    .select()
    .from(invoices)
    .where(eq(invoices.id, inv.invoiceId))
  const due = row!.totalMinor - row!.amountPaidMinor
  const session = await adapter.createCheckout({
    orgId: o.orgId,
    planId: o.planId,
    priceRef: "",
    currency: o.currency,
    successUrl: o.successUrl,
    cancelUrl: o.cancelUrl,
    invoiceId: inv.invoiceId,
    amountMinor: due,
    buyer: o.buyer,
    description: `Invoice ${row!.number ?? row!.id}`,
  })
  const [existing] = await tx
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(
        eq(payments.provider, adapter.code),
        eq(payments.providerRef, session.providerSessionRef)
      )
    )
  const paymentId =
    existing?.id ??
    (
      await tx
        .insert(payments)
        .values({
          orgId: o.orgId,
          invoiceId: inv.invoiceId,
          provider: adapter.code,
          providerRef: session.providerSessionRef,
          amountMinor: due,
          currency: o.currency,
          idempotencyKey: `checkout:${adapter.code}:${session.providerSessionRef}`,
        })
        .returning({ id: payments.id })
    )[0]!.id
  return {
    ok: true,
    invoiceId: inv.invoiceId,
    redirectUrl: session.url,
    paymentId,
  }
}
