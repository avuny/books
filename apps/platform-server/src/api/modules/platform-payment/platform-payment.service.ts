import { and, desc, eq } from "@avuny/db"
import {
  invoices,
  organizations,
  payments,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformPaymentErrorCode as Code,
  type PlatformConfirmPayment,
  type PlatformPayment,
  type PlatformPaymentList,
  type PlatformPaymentListQuery,
  type PlatformRejectPayment,
} from "@avuny/contracts/platform-admin"
import {
  confirmPayment,
  InvoiceError,
  rejectPayment,
  transitionSubscription,
} from "@avuny/entitlements"
import { fail, ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

type R<T> = Result<T>
const iso = (d: Date | null) => (d ? d.toISOString() : null)
const failCode = (code: string) => fail({ error: code, msg: code })

const rowsQuery = (db: DB) =>
  db
    .select({
      id: payments.id,
      orgId: payments.orgId,
      orgName: organizations.name,
      orgCode: organizations.code,
      invoiceId: payments.invoiceId,
      invoiceNumber: invoices.number,
      provider: payments.provider,
      status: payments.status,
      amountMinor: payments.amountMinor,
      currency: payments.currency,
      transferReference: payments.transferReference,
      proofFileKey: payments.proofFileKey,
      rejectReason: payments.rejectReason,
      reviewedAt: payments.reviewedAt,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .innerJoin(organizations, eq(organizations.id, payments.orgId))
    .innerJoin(invoices, eq(invoices.id, payments.invoiceId))

type Row = Awaited<ReturnType<typeof rowsQuery>>[number]
const toDto = (r: Row): PlatformPayment => ({
  ...r,
  status: r.status as PlatformPayment["status"],
  reviewedAt: iso(r.reviewedAt),
  createdAt: r.createdAt.toISOString(),
})

export async function listPlatformPayments(
  db: DB,
  query: PlatformPaymentListQuery
): Promise<R<PlatformPaymentList>> {
  const rows = await rowsQuery(db)
    .where(and(query.status ? eq(payments.status, query.status) : undefined))
    .orderBy(desc(payments.createdAt))
    .limit(query.limit)
  return ok({ data: { items: rows.map(toDto) } })
}

const getOne = async (db: DB, id: string) => {
  const [row] = await rowsQuery(db).where(eq(payments.id, id))
  return row ? toDto(row) : null
}

const invoiceCode = (e: unknown): string | null =>
  e instanceof InvoiceError ? e.code : null

/**
 * Confirm a manual transfer. In one transaction: the payment succeeds, the invoice is settled and,
 * when the invoice belongs to a subscription, the subscription gets `payment_succeeded` with the
 * invoice period, which activates it. A second confirm changes nothing (idempotent).
 */
export async function confirmPlatformPayment(
  db: DB,
  admin: PlatformAdmin,
  id: string,
  input: PlatformConfirmPayment,
  ctx: RequestContext
): Promise<R<PlatformPayment>> {
  let code: string | null = null
  try {
    await db.transaction(async (tx) => {
      const s = await confirmPayment(tx, id, { reviewedBy: admin.id })
      if (!s.changed) return
      if (s.invoicePaid) {
        const [inv] = await tx
          .select()
          .from(invoices)
          .where(eq(invoices.id, s.invoiceId))
        if (inv?.subscriptionId) {
          const now = new Date()
          const start = inv.periodStart ?? now
          const end =
            inv.periodEnd ?? new Date(start.getTime() + 30 * 86_400_000)
          await transitionSubscription(
            tx,
            inv.subscriptionId,
            {
              type: "payment_succeeded",
              at: now,
              periodStart: start,
              periodEnd: end,
            },
            { cause: "manual_transfer_confirmed" }
          )
        }
      }
      await writePlatformAudit(tx, {
        adminId: admin.id,
        action: PLATFORM_AUDIT_ACTIONS.PAYMENT_CONFIRMED,
        resource: "platform-payment",
        resourceId: id,
        before: { status: "pending" },
        after: { invoiceId: s.invoiceId, note: input.note ?? null },
        ipAddress: ctx.ipAddress,
      })
    })
  } catch (e) {
    code = invoiceCode(e)
    if (!code) throw e
  }
  if (code)
    return failCode(
      code === "INVOICE_NOT_FOUND" ? Code.PAYMENT_NOT_FOUND : code
    )
  const dto = await getOne(db, id)
  return dto ? ok({ data: dto }) : failCode(Code.PAYMENT_NOT_FOUND)
}

export async function rejectPlatformPayment(
  db: DB,
  admin: PlatformAdmin,
  id: string,
  input: PlatformRejectPayment,
  ctx: RequestContext
): Promise<R<PlatformPayment>> {
  let code: string | null = null
  try {
    await db.transaction(async (tx) => {
      const r = await rejectPayment(tx, id, input.reason, {
        reviewedBy: admin.id,
      })
      if (!r.changed) return
      await writePlatformAudit(tx, {
        adminId: admin.id,
        action: PLATFORM_AUDIT_ACTIONS.PAYMENT_REJECTED,
        resource: "platform-payment",
        resourceId: id,
        before: { status: "pending" },
        after: { reason: input.reason },
        ipAddress: ctx.ipAddress,
      })
    })
  } catch (e) {
    code = invoiceCode(e)
    if (!code) throw e
  }
  if (code) return failCode(code)
  const dto = await getOne(db, id)
  return dto ? ok({ data: dto }) : failCode(Code.PAYMENT_NOT_FOUND)
}
