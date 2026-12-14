import { and, desc, eq, gte, sql } from "@avuny/db"
import {
  invoices,
  organizations,
  payments,
  subscriptions,
  type DB,
} from "@avuny/db"
import type {
  PlatformBillingExport,
  PlatformBillingExportQuery,
  PlatformBillingMetrics,
} from "@avuny/contracts/platform-admin"
import { ok, type Result } from "@avuny/utils"
import { buildCsv } from "../../../lib/csv.js"

/**
 * CSV export and money metrics for billing admins (A5-05). Read only. Totals are per currency,
 * minor units, never summed across currencies. Cells that start with a formula character get a
 * leading quote so a spreadsheet does not run them.
 */

const stamp = (d: Date) => d.toISOString().slice(0, 10)

export async function exportBilling(
  db: DB,
  query: PlatformBillingExportQuery
): Promise<Result<PlatformBillingExport>> {
  const at = new Date()
  if (query.kind === "payments") {
    const rows = await db
      .select({
        id: payments.id,
        org: organizations.code,
        invoice: invoices.number,
        provider: payments.provider,
        status: payments.status,
        amountMinor: payments.amountMinor,
        currency: payments.currency,
        reference: payments.transferReference,
        createdAt: payments.createdAt,
      })
      .from(payments)
      .innerJoin(organizations, eq(organizations.id, payments.orgId))
      .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
      .where(query.status ? eq(payments.status, query.status) : undefined)
      .orderBy(desc(payments.createdAt))
      .limit(query.limit)
    const content = buildCsv(
      [
        "id",
        "organization",
        "invoice",
        "provider",
        "status",
        "amount_minor",
        "currency",
        "transfer_reference",
        "created_at",
      ],
      rows.map((r) => [
        r.id,
        r.org,
        r.invoice,
        r.provider,
        r.status,
        r.amountMinor,
        r.currency,
        r.reference,
        r.createdAt,
      ])
    )
    return ok({
      data: {
        fileName: `payments-${stamp(at)}.csv`,
        contentType: "text/csv; charset=utf-8",
        rowCount: rows.length,
        content,
      },
    })
  }
  const rows = await db
    .select({
      id: invoices.id,
      org: organizations.code,
      number: invoices.number,
      status: invoices.status,
      currency: invoices.currency,
      subtotalMinor: invoices.subtotalMinor,
      taxMinor: invoices.taxMinor,
      totalMinor: invoices.totalMinor,
      amountPaidMinor: invoices.amountPaidMinor,
      issuedAt: invoices.issuedAt,
      paidAt: invoices.paidAt,
      voidedAt: invoices.voidedAt,
      createdAt: invoices.createdAt,
    })
    .from(invoices)
    .innerJoin(organizations, eq(organizations.id, invoices.orgId))
    .where(query.status ? eq(invoices.status, query.status) : undefined)
    .orderBy(desc(invoices.createdAt))
    .limit(query.limit)
  const content = buildCsv(
    [
      "id",
      "organization",
      "number",
      "status",
      "currency",
      "subtotal_minor",
      "tax_minor",
      "total_minor",
      "amount_paid_minor",
      "issued_at",
      "paid_at",
      "voided_at",
      "created_at",
    ],
    rows.map((r) => [
      r.id,
      r.org,
      r.number,
      r.status,
      r.currency,
      r.subtotalMinor,
      r.taxMinor,
      r.totalMinor,
      r.amountPaidMinor,
      r.issuedAt,
      r.paidAt,
      r.voidedAt,
      r.createdAt,
    ])
  )
  return ok({
    data: {
      fileName: `invoices-${stamp(at)}.csv`,
      contentType: "text/csv; charset=utf-8",
      rowCount: rows.length,
      content,
    },
  })
}

export async function billingMetrics(
  db: DB
): Promise<Result<PlatformBillingMetrics>> {
  const now = new Date()
  const since = new Date(now.getTime() - 30 * 24 * 3_600_000)

  const subs = await db
    .select({ status: subscriptions.status, n: sql<number>`count(*)::int` })
    .from(subscriptions)
    .groupBy(subscriptions.status)

  const [pending] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(payments)
    .where(eq(payments.status, "pending"))

  const open = await db
    .select({
      currency: invoices.currency,
      count: sql<number>`count(*)::int`,
      totalMinor: sql<number>`coalesce(sum(${invoices.totalMinor}), 0)::bigint::float8`,
    })
    .from(invoices)
    .where(eq(invoices.status, "open"))
    .groupBy(invoices.currency)

  const paid = await db
    .select({
      currency: invoices.currency,
      count: sql<number>`count(*)::int`,
      totalMinor: sql<number>`coalesce(sum(${invoices.amountPaidMinor}), 0)::bigint::float8`,
    })
    .from(invoices)
    .where(and(eq(invoices.status, "paid"), gte(invoices.paidAt, since)))
    .groupBy(invoices.currency)

  // Refunds live in payment meta; the status carries the fact and updatedAt the time.
  const refunded = await db
    .select({
      currency: payments.currency,
      count: sql<number>`count(*)::int`,
      totalMinor: sql<number>`coalesce(sum(${payments.amountMinor}), 0)::bigint::float8`,
    })
    .from(payments)
    .where(and(eq(payments.status, "refunded"), gte(payments.updatedAt, since)))
    .groupBy(payments.currency)

  return ok({
    data: {
      generatedAt: now.toISOString(),
      subscriptionsByStatus: Object.fromEntries(
        subs.map((s) => [s.status, s.n])
      ),
      pendingPayments: pending?.n ?? 0,
      openInvoices: open.map((r) => ({
        ...r,
        totalMinor: Number(r.totalMinor),
      })),
      paidLast30Days: paid.map((r) => ({
        ...r,
        totalMinor: Number(r.totalMinor),
      })),
      refundedLast30Days: refunded.map((r) => ({
        ...r,
        totalMinor: Number(r.totalMinor),
      })),
    },
  })
}
