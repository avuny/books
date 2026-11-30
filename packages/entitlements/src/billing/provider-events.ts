import { and, eq } from "drizzle-orm"
import {
  payments,
  providerEvents,
  subscriptions,
  type DB,
  type Tx,
} from "@avuny/db"
import { activatePaidInvoice } from "./checkout.js"
import { confirmPayment, failPayment } from "./invoices.js"
import type { ProviderEvent } from "./provider-port.js"
import { transitionSubscription } from "../subscription-lifecycle.js"
import type { SubscriptionEvent } from "../subscription-machine.js"

type Exec = DB | Tx

export type LedgerOutcome =
  "applied" | "stale" | "unmatched" | "ignored" | "failed"

export type IngestResult =
  { duplicate: true } | { duplicate: false; outcome: LedgerOutcome }

const toMachineEvent = (e: ProviderEvent): SubscriptionEvent | null => {
  switch (e.type) {
    case "payment_succeeded":
      if (!e.periodStart || !e.periodEnd) return null
      return {
        type: "payment_succeeded",
        at: e.occurredAt,
        periodStart: e.periodStart,
        periodEnd: e.periodEnd,
      }
    case "payment_failed":
      return { type: "payment_failed", at: e.occurredAt }
    case "subscription_canceled":
      return { type: "cancel_requested", at: e.occurredAt, immediately: true }
    default:
      // Refunds are money records, not subscription state (S6-03).
      return null
  }
}

/** Strip secrets before a payload is stored. Adapters keep signatures out of events already. */
const safePayload = (e: ProviderEvent): Record<string, unknown> =>
  JSON.parse(JSON.stringify(e)) as Record<string, unknown>

/**
 * Ingest one normalized event (R18, AC8). The ledger row is written first and is unique per
 * `(provider, event_id)`: a duplicate delivery stops here with no effect. Then the event is matched
 * to a subscription by the gateway's reference and handed to the state machine, which ignores
 * anything older than the last applied event, so reordered events never move a subscription
 * backward. The row records the outcome either way.
 */
export async function ingestProviderEvent(
  tx: Exec,
  provider: string,
  event: ProviderEvent
): Promise<IngestResult> {
  const [row] = await tx
    .insert(providerEvents)
    .values({
      provider,
      eventId: event.eventId,
      type: event.type,
      payload: safePayload(event),
    })
    .onConflictDoNothing()
    .returning({ id: providerEvents.id })
  if (!row) return { duplicate: true }

  let outcome: LedgerOutcome
  let error: string | null = null
  try {
    outcome = await apply(tx, provider, event)
  } catch (e) {
    outcome = "failed"
    error = (e instanceof Error ? e.message : String(e)).slice(0, 500)
  }
  await tx
    .update(providerEvents)
    .set({ processedAt: new Date(), outcome, error })
    .where(eq(providerEvents.id, row.id))
  return { duplicate: false, outcome }
}

async function apply(
  tx: Exec,
  provider: string,
  event: ProviderEvent
): Promise<LedgerOutcome> {
  // One-off checkout: the event names the payment it settles (confirm or fail it, then activate).
  if (
    event.providerPaymentRef &&
    (event.type === "payment_succeeded" || event.type === "payment_failed")
  ) {
    const [pay] = await tx
      .select({ id: payments.id })
      .from(payments)
      .where(
        and(
          eq(payments.provider, provider),
          eq(payments.providerRef, event.providerPaymentRef)
        )
      )
    if (!pay) return "unmatched"
    if (event.type === "payment_failed")
      return (await failPayment(tx, pay.id)).changed ? "applied" : "ignored"
    const s = await confirmPayment(tx, pay.id, { now: event.occurredAt })
    if (!s.changed) return "ignored"
    if (s.invoicePaid)
      await activatePaidInvoice(tx, s.invoiceId, event.occurredAt)
    return "applied"
  }
  const machine = toMachineEvent(event)
  if (!machine) return "ignored"
  if (!event.providerSubscriptionRef) return "unmatched"
  const [sub] = await tx
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.provider, provider),
        eq(subscriptions.providerSubscriptionRef, event.providerSubscriptionRef)
      )
    )
  if (!sub) return "unmatched"
  const r = await transitionSubscription(tx, sub.id, machine, {
    cause: `provider:${provider}:${event.type}`,
  })
  if (!r.ok) throw new Error(r.code)
  return r.ignored ? "stale" : "applied"
}
