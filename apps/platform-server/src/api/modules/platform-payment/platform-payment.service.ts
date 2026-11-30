import { and, desc, eq } from "@avuny/db"
import { platformSettings } from "@avuny/db"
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
  type PlatformBankDetails,
  type PlatformConfirmPayment,
  type PlatformPayment,
  type PlatformPaymentList,
  type PlatformPaymentListQuery,
  type PlatformRejectPayment,
} from "@avuny/contracts/platform-admin"
import {
  activatePaidInvoice,
  BANK_TRANSFER_SETTING_KEY,
  loadBankTransferDetails,
  confirmPayment,
  InvoiceError,
  rejectPayment,
} from "@avuny/entitlements"
import {
  BankTransferDetailsSchema,
  type BankTransferDetails,
} from "@avuny/contracts/entitlement"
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
      if (s.invoicePaid) await activatePaidInvoice(tx, s.invoiceId)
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

export async function getBankDetails(db: DB): Promise<R<PlatformBankDetails>> {
  return ok({ data: { details: await loadBankTransferDetails(db) } })
}

/** Set the bank details buyers see. Stored as data in platform settings; audited. */
export async function setBankDetails(
  db: DB,
  admin: PlatformAdmin,
  input: BankTransferDetails,
  ctx: RequestContext
): Promise<R<PlatformBankDetails>> {
  const parsed = BankTransferDetailsSchema.safeParse(input)
  if (!parsed.success) return failCode(Code.BANK_DETAILS_INVALID)
  const before = await loadBankTransferDetails(db)
  await db.transaction(async (tx) => {
    await tx
      .insert(platformSettings)
      .values({
        key: BANK_TRANSFER_SETTING_KEY,
        value: parsed.data,
        updatedBy: admin.id,
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: parsed.data, updatedBy: admin.id, updatedAt: new Date() },
      })
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.BANK_DETAILS_UPDATED,
      resource: "platform-payment-provider",
      resourceId: BANK_TRANSFER_SETTING_KEY,
      before: { bankName: before?.bankName ?? null },
      after: { bankName: parsed.data.bankName },
      ipAddress: ctx.ipAddress,
    })
  })
  return ok({ data: { details: parsed.data } })
}
