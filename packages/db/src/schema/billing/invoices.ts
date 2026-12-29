import { sql } from "drizzle-orm"
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import {
  currency,
  isCurrency,
  lengthBetween,
  money,
  pk,
  timestamps,
  timestamptz,
} from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"
import { platformAdmins } from "../platform/admins.js"
import { plans } from "./plans.js"
import { subscriptions } from "./subscriptions.js"

/**
 * INVOICE_COUNTERS: our own per-organization number sequence (decision Q12, option b).
 * One row per organization. The next number is taken with an atomic update, so numbers have no
 * gaps from races. Gateways that issue their own numbers keep them in `invoices.provider_ref`.
 */
export const invoiceCounters = pgTable("invoice_counters", {
  orgId: orgRef("cascade").primaryKey(),
  lastNumber: integer("last_number").notNull().default(0),
})

/**
 * INVOICES: what the platform bills an organization. Minor units, one currency per invoice.
 * Status flow: draft, open, paid | void | uncollectible. Posted invoices (open and later) are not
 * edited; corrections are credit lines on a new invoice.
 */
export const invoices = pgTable(
  "invoices",
  {
    id: pk(),
    orgId: orgRef(),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id, {
      onDelete: "set null",
    }),
    // The plan this invoice buys. Paying it moves the organization to that plan (null: renewal of the current one).
    planId: uuid("plan_id").references(() => plans.id, { onDelete: "set null" }),
    // Null while draft; assigned when the invoice is issued.
    number: text("number"),
    status: text("status").notNull().default("draft"),
    currency: currency(),
    subtotalMinor: money("subtotal_minor"),
    taxMinor: money("tax_minor").default(0),
    totalMinor: money("total_minor"),
    amountPaidMinor: money("amount_paid_minor").default(0),
    periodStart: timestamptz("period_start"),
    periodEnd: timestamptz("period_end"),
    issuedAt: timestamptz("issued_at"),
    dueAt: timestamptz("due_at"),
    paidAt: timestamptz("paid_at"),
    voidedAt: timestamptz("voided_at"),
    provider: text("provider"),
    providerRef: text("provider_ref"),
    notes: text("notes"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("invoices_org_number_uidx")
      .on(t.orgId, t.number)
      .where(sql`${t.number} is not null`),
    uniqueIndex("invoices_provider_ref_uidx")
      .on(t.provider, t.providerRef)
      .where(sql`${t.providerRef} is not null`),
    index("invoices_org_idx").on(t.orgId, t.createdAt),
    index("invoices_subscription_idx").on(t.subscriptionId),
    index("invoices_status_idx").on(t.status),
    check(
      "invoices_status_chk",
      sql`${t.status} in ('draft', 'open', 'paid', 'void', 'uncollectible')`
    ),
    check("invoices_currency_chk", isCurrency(t.currency)),
    check(
      "invoices_amounts_chk",
      sql`${t.subtotalMinor} >= 0 and ${t.taxMinor} >= 0 and ${t.totalMinor} = ${t.subtotalMinor} + ${t.taxMinor} and ${t.amountPaidMinor} >= 0`
    ),
    check(
      "invoices_number_chk",
      sql`(${t.status} = 'draft') = (${t.number} is null)`
    ),
    check(
      "invoices_notes_chk",
      sql`${t.notes} is null or ${lengthBetween(t.notes, 1, 1000)}`
    ),
  ]
)

/** INVOICE_LINES: one charge or credit. A credit has a negative amount. */
export const invoiceLines = pgTable(
  "invoice_lines",
  {
    id: pk(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("plan"),
    description: text("description").notNull(),
    quantity: integer("quantity").notNull().default(1),
    unitAmountMinor: bigint("unit_amount_minor", { mode: "number" }).notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    sort: integer("sort").notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    index("invoice_lines_invoice_idx").on(t.invoiceId, t.sort),
    check(
      "invoice_lines_kind_chk",
      sql`${t.kind} in ('plan', 'addon', 'proration', 'credit', 'tax', 'other')`
    ),
    check(
      "invoice_lines_description_chk",
      lengthBetween(t.description, 1, 300)
    ),
    check("invoice_lines_quantity_chk", sql`${t.quantity} >= 1`),
    check(
      "invoice_lines_amount_chk",
      sql`${t.amountMinor} = ${t.unitAmountMinor} * ${t.quantity}`
    ),
  ]
)

/**
 * PAYMENTS: money received (or attempted) against an invoice. The idempotency key makes a retried
 * confirmation or a replayed gateway event a no-op (PA-R12). `provider` is a gateway code, for
 * example `manual_transfer`.
 */
export const payments = pgTable(
  "payments",
  {
    id: pk(),
    orgId: orgRef(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "restrict" }),
    provider: text("provider").notNull(),
    providerRef: text("provider_ref"),
    status: text("status").notNull().default("pending"),
    amountMinor: money("amount_minor"),
    /**
     * Refunded so far, in the payment's own minor units. A refund adds to this only while the sum
     * stays at or below `amount_minor`, which is what makes partial refunds add up and stops the
     * ledger from ever returning more than it took (#2139). Zero on a payment nobody refunded.
     */
    refundedMinor: bigint("refunded_minor", { mode: "number" })
      .notNull()
      .default(0),
    currency: currency(),
    idempotencyKey: text("idempotency_key").notNull(),
    // Proof file key for a manual transfer, reference number the owner typed, and review trail.
    proofFileKey: text("proof_file_key"),
    transferReference: text("transfer_reference"),
    submittedBy: uuid("submitted_by").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedBy: uuid("reviewed_by").references(() => platformAdmins.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamptz("reviewed_at"),
    rejectReason: text("reject_reason"),
    meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("payments_idempotency_uidx").on(t.idempotencyKey),
    uniqueIndex("payments_provider_ref_uidx")
      .on(t.provider, t.providerRef)
      .where(sql`${t.providerRef} is not null`),
    index("payments_invoice_idx").on(t.invoiceId),
    index("payments_org_idx").on(t.orgId, t.createdAt),
    index("payments_status_idx").on(t.status),
    check(
      "payments_status_chk",
      sql`${t.status} in ('pending', 'succeeded', 'failed', 'rejected', 'refunded')`
    ),
    check("payments_amount_chk", sql`${t.amountMinor} > 0`),
    check(
      "payments_refunded_minor_chk",
      sql`${t.refundedMinor} >= 0 and ${t.refundedMinor} <= ${t.amountMinor}`
    ),
    check("payments_currency_chk", isCurrency(t.currency)),
    check(
      "payments_reject_reason_chk",
      sql`${t.rejectReason} is null or ${lengthBetween(t.rejectReason, 1, 500)}`
    ),
  ]
)
