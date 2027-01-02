import { and, eq, inArray } from "drizzle-orm"
import {
  invoices,
  planPrices,
  planVersions,
  plans,
  subscriptions,
  type DB,
  type Tx,
} from "@avuny/db"
import { SUBSCRIPTION_LIVE_STATUSES } from "@avuny/contracts/entitlement"
import { createDraftInvoice, issueInvoice } from "./invoices.js"
import { assignPlanByAdmin } from "../subscription-admin.js"
import { startSubscription } from "../subscription-start.js"
import { transitionSubscription } from "../subscription-lifecycle.js"

type Exec = DB | Tx

export type CheckoutInterval = "monthly" | "yearly"

export type TransferCheckoutResult =
  | { ok: true; invoiceId: string; reused: boolean }
  | {
      ok: false
      code: "PLAN_NOT_FOUND" | "PLAN_NOT_PURCHASABLE" | "PRICE_NOT_FOUND"
    }

/** Add whole months in UTC, clamping the day (31 Jan + 1 month = 28/29 Feb). */
export const addMonthsUtc = (d: Date, months: number): Date => {
  const out = new Date(d.getTime())
  const day = out.getUTCDate()
  out.setUTCDate(1)
  out.setUTCMonth(out.getUTCMonth() + months)
  const last = new Date(
    Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)
  ).getUTCDate()
  out.setUTCDate(Math.min(day, last))
  return out
}

/**
 * The interval an invoice was issued for, derived from its period: checkout issues exactly
 * 1 month (monthly) or 12 months (yearly) from `periodStart`. Invoices carry no interval
 * column, so reuse matching derives it here; anything else (missing or irregular period)
 * matches no interval and is never reused for a new checkout.
 */
export const invoiceInterval = (
  periodStart: Date | null,
  periodEnd: Date | null
): CheckoutInterval | null => {
  if (!periodStart || !periodEnd) return null
  if (addMonthsUtc(periodStart, 1).getTime() === periodEnd.getTime())
    return "monthly"
  if (addMonthsUtc(periodStart, 12).getTime() === periodEnd.getTime())
    return "yearly"
  return null
}

/**
 * Start paying for a plan by bank transfer: issue an invoice for the plan's active price
 * (currency and interval are data). Nothing about the subscription changes until the payment is
 * confirmed (`activatePaidInvoice`). Asking again for the same plan, currency and interval while
 * an invoice is still open returns that invoice instead of a second one.
 */
export async function createTransferCheckout(
  tx: Exec,
  o: {
    orgId: string
    planId: string
    currency: string
    interval: CheckoutInterval
    now?: Date
    dueDays?: number
  }
): Promise<TransferCheckoutResult> {
  const now = o.now ?? new Date()
  const [plan] = await tx.select().from(plans).where(eq(plans.id, o.planId))
  if (!plan) return { ok: false, code: "PLAN_NOT_FOUND" }
  if (!plan.isPurchasable) return { ok: false, code: "PLAN_NOT_PURCHASABLE" }
  const [price] = await tx
    .select({ amountMinor: planPrices.amountMinor })
    .from(planPrices)
    .innerJoin(planVersions, eq(planVersions.id, planPrices.planVersionId))
    .where(
      and(
        eq(planVersions.planId, o.planId),
        eq(planVersions.status, "published"),
        eq(planPrices.currency, o.currency),
        eq(planPrices.interval, o.interval),
        eq(planPrices.isActive, true)
      )
    )
  if (!price) return { ok: false, code: "PRICE_NOT_FOUND" }

  const open = await tx
    .select()
    .from(invoices)
    .where(
      and(
        eq(invoices.orgId, o.orgId),
        eq(invoices.planId, o.planId),
        eq(invoices.status, "open"),
        eq(invoices.currency, o.currency)
      )
    )
  const reusable = open.find(
    (inv) => invoiceInterval(inv.periodStart, inv.periodEnd) === o.interval
  )
  if (reusable) return { ok: true, invoiceId: reusable.id, reused: true }

  const end = addMonthsUtc(now, o.interval === "yearly" ? 12 : 1)
  const draft = await createDraftInvoice(tx, {
    orgId: o.orgId,
    currency: o.currency,
    lines: [
      {
        kind: "plan",
        description: `${plan.name} (${o.interval})`,
        unitAmountMinor: price.amountMinor,
      },
    ],
    periodStart: now,
    periodEnd: end,
    dueAt: new Date(now.getTime() + (o.dueDays ?? 7) * 86_400_000),
    provider: null,
  })
  await tx
    .update(invoices)
    .set({ planId: o.planId })
    .where(eq(invoices.id, draft.id))
  const issued = await issueInvoice(tx, draft.id, { now })
  return { ok: true, invoiceId: issued.id, reused: false }
}

/**
 * A paid invoice takes effect: put the organization on the invoice's plan (starting a subscription
 * with no trial when it has none, or replacing the live one when the plan differs) and send
 * `payment_succeeded` with the invoice period. Safe to call from the confirm transaction only once:
 * the caller guards with `confirmPayment(...).changed`.
 */
export async function activatePaidInvoice(
  tx: Exec,
  invoiceId: string,
  now: Date = new Date()
): Promise<{ subscriptionId: string | null }> {
  const [inv] = await tx
    .select()
    .from(invoices)
    .where(eq(invoices.id, invoiceId))
  if (!inv) return { subscriptionId: null }
  const liveOf = async () =>
    (
      await tx
        .select()
        .from(subscriptions)
        .where(
          and(
            eq(subscriptions.orgId, inv.orgId),
            inArray(subscriptions.status, [...SUBSCRIPTION_LIVE_STATUSES])
          )
        )
    )[0]
  let live = await liveOf()
  if (inv.planId && live?.planId !== inv.planId) {
    await assignPlanByAdmin(tx, {
      orgId: inv.orgId,
      planId: inv.planId,
      reason: `Paid invoice ${inv.number ?? inv.id}`,
      now,
    })
    live = await liveOf()
  } else if (!live && inv.planId) {
    await startSubscription(tx, {
      orgId: inv.orgId,
      planId: inv.planId,
      now,
      allowTrial: false,
    })
    live = await liveOf()
  }
  if (!live) return { subscriptionId: null }
  const start = inv.periodStart ?? now
  const end = inv.periodEnd ?? addMonthsUtc(start, 1)
  await transitionSubscription(
    tx,
    live.id,
    { type: "payment_succeeded", at: now, periodStart: start, periodEnd: end },
    { cause: "invoice_paid" }
  )
  return { subscriptionId: live.id }
}
