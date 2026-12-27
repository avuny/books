import { and, eq, sql } from "drizzle-orm"
import { sanitizeFailureReason } from "./provider-failure.js"
import {
  invoiceCounters,
  invoiceLines,
  invoices,
  payments,
  type DB,
  type Tx,
} from "@avuny/db"

type Exec = DB | Tx

export type InvoiceLineInput = {
  kind?: "plan" | "addon" | "proration" | "credit" | "tax" | "other"
  description: string
  quantity?: number
  unitAmountMinor: number
}

export type CreateInvoiceInput = {
  orgId: string
  subscriptionId?: string | null
  currency: string
  lines: InvoiceLineInput[]
  taxMinor?: number
  periodStart?: Date | null
  periodEnd?: Date | null
  dueAt?: Date | null
  provider?: string | null
  providerRef?: string | null
  notes?: string | null
}

export class InvoiceError extends Error {
  constructor(
    readonly code:
      | "INVOICE_NOT_FOUND"
      | "INVOICE_NOT_DRAFT"
      | "INVOICE_NOT_OPEN"
      | "INVOICE_EMPTY"
      | "INVOICE_NEGATIVE_TOTAL"
      | "PAYMENT_NOT_FOUND"
      | "PAYMENT_NOT_PENDING"
      | "PAYMENT_CURRENCY_MISMATCH"
      | "PAYMENT_AMOUNT_MISMATCH",
    message?: string
  ) {
    super(message ?? code)
  }
}

export type ProviderCollectionCheck =
  | { ok: true }
  | { ok: false; code: "PAYMENT_AMOUNT_MISMATCH" | "PAYMENT_CURRENCY_MISMATCH" }

/**
 * Does what the gateway collected match the invoice this payment settles (#2138, BKS-09)?
 *
 * Only the gateway's own numbers are evidence: the payment row is written from the invoice, so it
 * agrees with the invoice by construction. A field the gateway did not report is not evidence
 * either way, and the caller decides what an unreported amount means; this check only refuses a
 * reported value that disagrees. A short payment is refused rather than recorded as a partial
 * settlement: partial settlement of a plan invoice is a policy nobody has set.
 */
export const checkProviderCollection = (
  collected: { amountMinor?: number; currency?: string },
  payment: { amountMinor: number; currency: string },
  invoice: { currency: string }
): ProviderCollectionCheck => {
  if (collected.currency !== undefined && collected.currency !== invoice.currency)
    return { ok: false, code: "PAYMENT_CURRENCY_MISMATCH" }
  if (
    collected.amountMinor !== undefined &&
    collected.amountMinor !== payment.amountMinor
  )
    return { ok: false, code: "PAYMENT_AMOUNT_MISMATCH" }
  return { ok: true }
}

/** Format a per-organization number. The prefix is a parameter so a product can change it. */
export const formatInvoiceNumber = (n: number, prefix = "INV"): string =>
  `${prefix}-${String(n).padStart(6, "0")}`

/** Sum of lines. Credit lines carry negative amounts, so they reduce the subtotal. */
export const subtotalOf = (lines: InvoiceLineInput[]): number =>
  lines.reduce((s, l) => s + l.unitAmountMinor * (l.quantity ?? 1), 0)

/** Create a draft invoice with its lines. No number yet. */
export async function createDraftInvoice(tx: Exec, input: CreateInvoiceInput) {
  if (input.lines.length === 0) throw new InvoiceError("INVOICE_EMPTY")
  const subtotal = subtotalOf(input.lines)
  const tax = input.taxMinor ?? 0
  if (subtotal < 0 || subtotal + tax < 0)
    throw new InvoiceError("INVOICE_NEGATIVE_TOTAL")
  const [inv] = await tx
    .insert(invoices)
    .values({
      orgId: input.orgId,
      subscriptionId: input.subscriptionId ?? null,
      currency: input.currency,
      subtotalMinor: subtotal,
      taxMinor: tax,
      totalMinor: subtotal + tax,
      periodStart: input.periodStart ?? null,
      periodEnd: input.periodEnd ?? null,
      dueAt: input.dueAt ?? null,
      provider: input.provider ?? null,
      providerRef: input.providerRef ?? null,
      notes: input.notes ?? null,
    })
    .returning()
  await tx.insert(invoiceLines).values(
    input.lines.map((l, i) => ({
      invoiceId: inv!.id,
      kind: l.kind ?? "plan",
      description: l.description,
      quantity: l.quantity ?? 1,
      unitAmountMinor: l.unitAmountMinor,
      amountMinor: l.unitAmountMinor * (l.quantity ?? 1),
      sort: i,
    }))
  )
  return inv!
}

/** Take the next number for an organization. One atomic upsert, safe under concurrency. */
export async function nextInvoiceNumber(
  tx: Exec,
  orgId: string,
  prefix = "INV"
): Promise<string> {
  const [row] = await tx
    .insert(invoiceCounters)
    .values({ orgId, lastNumber: 1 })
    .onConflictDoUpdate({
      target: invoiceCounters.orgId,
      set: { lastNumber: sql`${invoiceCounters.lastNumber} + 1` },
    })
    .returning({ n: invoiceCounters.lastNumber })
  return formatInvoiceNumber(row!.n, prefix)
}

/** Issue a draft: assign its number and open it. A zero-total invoice is paid at once. */
export async function issueInvoice(
  tx: Exec,
  invoiceId: string,
  opts: { now?: Date; prefix?: string } = {}
) {
  const now = opts.now ?? new Date()
  const [inv] = await tx
    .select()
    .from(invoices)
    .where(eq(invoices.id, invoiceId))
    .for("update")
  if (!inv) throw new InvoiceError("INVOICE_NOT_FOUND")
  if (inv.status !== "draft") throw new InvoiceError("INVOICE_NOT_DRAFT")
  const number = await nextInvoiceNumber(tx, inv.orgId, opts.prefix)
  const free = inv.totalMinor === 0
  const [out] = await tx
    .update(invoices)
    .set({
      number,
      status: free ? "paid" : "open",
      issuedAt: now,
      paidAt: free ? now : null,
      updatedAt: now,
    })
    .where(eq(invoices.id, invoiceId))
    .returning()
  return out!
}

/** Void an open invoice that has no money against it. A draft has no number and is simply dropped by the caller. */
export async function voidInvoice(
  tx: Exec,
  invoiceId: string,
  now = new Date()
) {
  const [inv] = await tx
    .select()
    .from(invoices)
    .where(eq(invoices.id, invoiceId))
    .for("update")
  if (!inv) throw new InvoiceError("INVOICE_NOT_FOUND")
  if (inv.status === "void") return inv
  if (inv.status !== "open" || inv.amountPaidMinor > 0)
    throw new InvoiceError("INVOICE_NOT_OPEN")
  const [out] = await tx
    .update(invoices)
    .set({ status: "void", voidedAt: now, updatedAt: now })
    .where(eq(invoices.id, invoiceId))
    .returning()
  return out!
}

export type SubmitPaymentInput = {
  invoiceId: string
  provider: string
  idempotencyKey: string
  amountMinor?: number
  providerRef?: string | null
  proofFileKey?: string | null
  transferReference?: string | null
  submittedBy?: string | null
  meta?: Record<string, unknown>
}

/** Record a pending payment against an open invoice. Same idempotency key returns the same row. */
export async function submitPayment(tx: Exec, input: SubmitPaymentInput) {
  const [existing] = await tx
    .select()
    .from(payments)
    .where(eq(payments.idempotencyKey, input.idempotencyKey))
  if (existing) return { payment: existing, created: false }
  const [inv] = await tx
    .select()
    .from(invoices)
    .where(eq(invoices.id, input.invoiceId))
  if (!inv) throw new InvoiceError("INVOICE_NOT_FOUND")
  if (inv.status !== "open") throw new InvoiceError("INVOICE_NOT_OPEN")
  const [p] = await tx
    .insert(payments)
    .values({
      orgId: inv.orgId,
      invoiceId: inv.id,
      provider: input.provider,
      providerRef: input.providerRef ?? null,
      amountMinor: input.amountMinor ?? inv.totalMinor - inv.amountPaidMinor,
      currency: inv.currency,
      idempotencyKey: input.idempotencyKey,
      proofFileKey: input.proofFileKey ?? null,
      transferReference: input.transferReference ?? null,
      submittedBy: input.submittedBy ?? null,
      meta: input.meta ?? {},
    })
    .returning()
  return { payment: p!, created: true }
}

export type PaymentSettlement = {
  paymentId: string
  invoiceId: string
  orgId: string
  invoicePaid: boolean
  /** True only on the call that moved the payment from pending to succeeded. */
  changed: boolean
  periodStart: Date | null
  periodEnd: Date | null
}

/**
 * Mark a pending payment as succeeded and settle the invoice. Calling it again on a succeeded
 * payment is a no-op (`changed: false`), so a retried confirmation never double-counts.
 * The caller then sends `payment_succeeded` to the subscription machine when `invoicePaid`.
 */
/**
 * Settle a pending payment.
 *
 * `providerAmountMinor` and `providerCurrency` are what the gateway says it actually collected, and
 * they exist because the payment row cannot vouch for itself: the row is written from the invoice,
 * so comparing the row's currency to the invoice's was a check that could never fail (#2138, BKS-09).
 * A gateway that collected less than the invoice asked for must not settle it in full, so a mismatch
 * throws before any write and the caller records the failure.
 */
export async function confirmPayment(
  tx: Exec,
  paymentId: string,
  opts: {
    reviewedBy?: string | null
    now?: Date
    /** What the gateway collected, when the caller has it (webhooks). Manual review passes neither. */
    providerAmountMinor?: number
    providerCurrency?: string
  } = {}
): Promise<PaymentSettlement> {
  const now = opts.now ?? new Date()
  const [p] = await tx
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId))
    .for("update")
  if (!p) throw new InvoiceError("PAYMENT_NOT_FOUND")
  const [inv] = await tx
    .select()
    .from(invoices)
    .where(eq(invoices.id, p.invoiceId))
    .for("update")
  if (!inv) throw new InvoiceError("INVOICE_NOT_FOUND")
  const base = {
    paymentId: p.id,
    invoiceId: inv.id,
    orgId: inv.orgId,
    periodStart: inv.periodStart,
    periodEnd: inv.periodEnd,
  }
  if (p.status === "succeeded")
    return { ...base, invoicePaid: inv.status === "paid", changed: false }
  if (p.status !== "pending") throw new InvoiceError("PAYMENT_NOT_PENDING")
  // What the gateway says it collected is checked against the invoice. The row's own currency is
  // checked too, but only as row consistency: a row written from the invoice agrees with it by
  // construction, which is why the row alone could never catch a short payment.
  const check = checkProviderCollection(
    { amountMinor: opts.providerAmountMinor, currency: opts.providerCurrency },
    p,
    inv
  )
  if (!check.ok) throw new InvoiceError(check.code)
  if (p.currency !== inv.currency)
    throw new InvoiceError("PAYMENT_CURRENCY_MISMATCH")
  if (inv.status !== "open") throw new InvoiceError("INVOICE_NOT_OPEN")
  await tx
    .update(payments)
    .set({
      status: "succeeded",
      reviewedBy: opts.reviewedBy ?? null,
      reviewedAt: opts.reviewedBy ? now : null,
      updatedAt: now,
    })
    .where(and(eq(payments.id, p.id), eq(payments.status, "pending")))
  const paid = inv.amountPaidMinor + p.amountMinor
  const full = paid >= inv.totalMinor
  await tx
    .update(invoices)
    .set({
      amountPaidMinor: paid,
      status: full ? "paid" : "open",
      paidAt: full ? now : null,
      updatedAt: now,
    })
    .where(eq(invoices.id, inv.id))
  return { ...base, invoicePaid: full, changed: true }
}

/** Reject a pending payment with a reason (for example an unreadable proof). The invoice stays open. */
export async function rejectPayment(
  tx: Exec,
  paymentId: string,
  reason: string,
  opts: { reviewedBy?: string | null; now?: Date } = {}
) {
  const now = opts.now ?? new Date()
  const [p] = await tx
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId))
    .for("update")
  if (!p) throw new InvoiceError("PAYMENT_NOT_FOUND")
  if (p.status === "rejected") return { payment: p, changed: false }
  if (p.status !== "pending") throw new InvoiceError("PAYMENT_NOT_PENDING")
  const [out] = await tx
    .update(payments)
    .set({
      status: "rejected",
      rejectReason: reason,
      reviewedBy: opts.reviewedBy ?? null,
      reviewedAt: now,
      updatedAt: now,
    })
    .where(eq(payments.id, paymentId))
    .returning()
  return { payment: out!, changed: true }
}

/**
 * A gateway reported the payment failed. The invoice stays open so the buyer can try again.
 *
 * The provider's own reason is kept on the payment under `meta.providerFailure` as
 * `{ reason: string | null, at: ISO string, truncated?: true }`, so the platform panel can say why it
 * failed and the tenant's billing screen can read the same field later without a migration or a
 * second write. The text is third-party input, so it is bounded to 300 characters, flattened to one
 * line and stripped of anything that looks like a credential before it is stored.
 */
export async function failPayment(
  tx: Exec,
  paymentId: string,
  opts: { now?: Date; reason?: string | null } = {}
) {
  const now = opts.now ?? new Date()
  // The reason comes from a webhook body we do not control: bound and redact it before storing.
  const failure = sanitizeFailureReason(opts.reason)
  const [p] = await tx
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId))
    .for("update")
  if (!p) throw new InvoiceError("PAYMENT_NOT_FOUND")
  if (p.status !== "pending") return { changed: false }
  await tx
    .update(payments)
    .set({
      status: "failed",
      updatedAt: now,
      meta: {
        ...p.meta,
        providerFailure: {
          reason: failure.reason,
          at: now.toISOString(),
          ...(failure.truncated ? { truncated: true } : {}),
        },
      },
    })
    .where(eq(payments.id, paymentId))
  return { changed: true }
}

/**
 * A gateway reported a refund against a settled payment. Ledger only, the same convention as the
 * platform refund (A5-01): the payment moves `succeeded` -> `refunded` and `meta.refund` records
 * the reason, the idempotency key, when, by whom and how much. The invoice and the subscription
 * are not moved (S6-03: refunds are money records, not subscription state). A partial refund
 * (less than the payment) is recorded in `meta.refund` with `partial: true` and the payment
 * stays `succeeded`, because only a full refund settles the payment as refunded. The gateway's
 * amount and currency are checked against the payment before any write, so a refund that does
 * not match the money it claims to return fails visibly instead of recording. Replaying the
 * same key, or refunding a payment that never succeeded, changes nothing.
 */
export async function refundPayment(
  tx: Exec,
  paymentId: string,
  opts: {
    now?: Date
    amountMinor: number
    currency: string
    /** Same key on retry means the same refund (PA-R12). */
    key: string
    reason: string
    by: string
  }
) {
  const now = opts.now ?? new Date()
  const [p] = await tx
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId))
    .for("update")
  if (!p) throw new InvoiceError("PAYMENT_NOT_FOUND")
  const recorded = p.meta.refund as { key?: string } | undefined
  if (recorded?.key === opts.key) return { changed: false }
  if (p.status !== "succeeded") return { changed: false }
  if (opts.currency !== p.currency)
    throw new InvoiceError("PAYMENT_CURRENCY_MISMATCH")
  if (opts.amountMinor <= 0 || opts.amountMinor > p.amountMinor)
    throw new InvoiceError("PAYMENT_AMOUNT_MISMATCH")
  const full = opts.amountMinor === p.amountMinor
  await tx
    .update(payments)
    .set({
      status: full ? "refunded" : p.status,
      updatedAt: now,
      meta: {
        ...p.meta,
        refund: {
          reason: opts.reason,
          key: opts.key,
          at: now.toISOString(),
          by: opts.by,
          amountMinor: opts.amountMinor,
          currency: opts.currency,
          ...(full ? {} : { partial: true }),
        },
      },
    })
    .where(eq(payments.id, paymentId))
  return { changed: true }
}
