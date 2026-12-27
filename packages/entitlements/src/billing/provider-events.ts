import { and, eq } from "drizzle-orm"
import {
  payments,
  providerEvents,
  subscriptions,
  type DB,
  type Tx,
} from "@avuny/db"
import { activatePaidInvoice } from "./checkout.js"
import {
  confirmPayment,
  failPayment,
  refundPayment,
} from "./invoices.js"
import type { ProviderEvent } from "./provider-port.js"
import { transitionSubscription } from "../subscription-lifecycle.js"
import type { SubscriptionEvent } from "../subscription-machine.js"

type Exec = DB | Tx

/** A `payment_succeeded` that does not say what it collected cannot be checked against the invoice. */
export const PROVIDER_AMOUNT_UNVERIFIED = "PROVIDER_EVENT_AMOUNT_UNVERIFIED"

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
  // A refund is a money record against the payment it names (S6-03): record it on the
  // payment, subscription state unmoved. Without the gateway's amount and currency
  // nothing is verified, so the event fails visibly instead of recording (#2138).
  if (event.type === "refund_succeeded") {
    if (!event.providerPaymentRef) return "unmatched"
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
    if (!event.amountMinor || !event.currency)
      throw new Error(PROVIDER_AMOUNT_UNVERIFIED)
    const r = await refundPayment(tx, pay.id, {
      now: event.occurredAt,
      amountMinor: event.amountMinor,
      currency: event.currency,
      key: `${provider}:${event.eventId}`,
      reason: `provider:${provider}:refund_succeeded`,
      by: `provider:${provider}`,
    })
    return r.changed ? "applied" : "ignored"
  }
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
      return (
        await failPayment(tx, pay.id, {
          now: event.occurredAt,
          reason: event.reason ?? null,
        })
      ).changed
        ? "applied"
        : "ignored"
    // The amount and currency the gateway reports are the only evidence of what was actually
    // collected. Without them nothing is verified, and an unverified payment must not settle an
    // invoice, so the event fails visibly instead of confirming on the row's own word (#2138).
    if (event.amountMinor === undefined || !event.currency)
      throw new Error(PROVIDER_AMOUNT_UNVERIFIED)
    const s = await confirmPayment(tx, pay.id, {
      now: event.occurredAt,
      providerAmountMinor: event.amountMinor,
      providerCurrency: event.currency,
    })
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

const DATE_KEYS = ["occurredAt", "periodStart", "periodEnd"] as const

/** The ledger stores the normalized event as JSON, so its dates come back as strings. */
const reviveEvent = (payload: Record<string, unknown>): ProviderEvent => {
  const e: Record<string, unknown> = { ...payload }
  for (const k of DATE_KEYS)
    if (typeof e[k] === "string") e[k] = new Date(e[k] as string)
  return e as unknown as ProviderEvent
}

export type ReplayResult =
  | { ok: true; before: LedgerOutcome | null; outcome: LedgerOutcome }
  | { ok: false; code: "EVENT_NOT_FOUND" | "EVENT_NOT_REPLAYABLE" }

/**
 * Replay one stored event through the normal handler (A5-03, PA-R11). Only an event that did not
 * land (failed or unmatched) can be replayed, for example after the payment it names was created
 * late. The handler is the same one the webhook uses and is idempotent: a payment already
 * confirmed is left alone and an older event never moves a subscription back. The row is locked
 * so two replays cannot run together, and it keeps the new outcome.
 */
export async function replayProviderEvent(
  tx: Tx,
  id: string
): Promise<ReplayResult> {
  const [row] = await tx
    .select()
    .from(providerEvents)
    .where(eq(providerEvents.id, id))
    .for("update")
  if (!row) return { ok: false, code: "EVENT_NOT_FOUND" }
  if (row.outcome !== "failed" && row.outcome !== "unmatched")
    return { ok: false, code: "EVENT_NOT_REPLAYABLE" }
  let outcome: LedgerOutcome
  let error: string | null = null
  try {
    outcome = await apply(tx, row.provider, reviveEvent(row.payload))
  } catch (e) {
    outcome = "failed"
    error = (e instanceof Error ? e.message : String(e)).slice(0, 500)
  }
  await tx
    .update(providerEvents)
    .set({ processedAt: new Date(), outcome, error })
    .where(eq(providerEvents.id, id))
  return { ok: true, before: row.outcome, outcome }
}
