import {
  decodeKeysetCursor,
  encodeKeysetCursor,
} from "../../../lib/keyset-cursor.js"
import { and, desc, eq, ilike, lt, or, sql } from "@avuny/db"
import { platformSettings } from "@avuny/db"
import {
  invoices,
  organizations,
  payments,
  providerEvents,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformPaymentErrorCode as Code,
  type PlatformBankDetails,
  type PlatformLegalDetails,
  type PlatformConfirmPayment,
  type PlatformInvoice,
  type PlatformInvoiceList,
  type PlatformInvoiceListQuery,
  type PlatformVoidInvoice,
  type PlatformPayment,
  type PlatformPaymentList,
  type PlatformPaymentListQuery,
  type PlatformProviderEvent,
  type PlatformProviderEventList,
  type PlatformProviderEventListQuery,
  type PlatformRejectPayment,
  type PlatformRefundPayment,
} from "@avuny/contracts/platform-admin"
import {
  activatePaidInvoice,
  truncateText,
  BANK_TRANSFER_SETTING_KEY,
  loadBankTransferDetails,
  loadLegalDetails,
  LEGAL_DETAILS_SETTING_KEY,
  confirmPayment,
  InvoiceError,
  rejectPayment,
  replayProviderEvent,
  voidInvoice,
} from "@avuny/entitlements"
import {
  BankTransferDetailsSchema,
  LegalDetailsSchema,
  type BankTransferDetails,
  type LegalDetails,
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
      refundedMinor: payments.refundedMinor,
      currency: payments.currency,
      transferReference: payments.transferReference,
      proofFileKey: payments.proofFileKey,
      rejectReason: payments.rejectReason,
      meta: payments.meta,
      reviewedAt: payments.reviewedAt,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .innerJoin(organizations, eq(organizations.id, payments.orgId))
    .innerJoin(invoices, eq(invoices.id, payments.invoiceId))

type Row = Awaited<ReturnType<typeof rowsQuery>>[number]
type RefundMeta = {
  reason: string
  key: string
  at: string
  by: string
  /** Absent on a refund recorded before `refunded_minor` existed; that payment's status carries it. */
  amountMinor?: number
}
const refundOf = (meta: Record<string, unknown> | null): RefundMeta | null => {
  const r = meta?.refund as RefundMeta | undefined
  return r && typeof r.reason === "string" ? r : null
}
/** Every refund recorded against the payment, oldest first. */
const refundsOf = (meta: Record<string, unknown> | null): RefundMeta[] => {
  const list = meta?.refunds
  if (Array.isArray(list))
    return list.filter(
      (r): r is RefundMeta =>
        !!r && typeof (r as RefundMeta).key === "string"
    )
  const single = refundOf(meta)
  return single ? [single] : []
}
/**
 * Refunded so far in the payment's minor units. A payment refunded before `refunded_minor` existed
 * still carries 0 in that column, so for that one row the status is the record (#2139).
 */
const refundedSoFar = (r: {
  status: string
  amountMinor: number
  refundedMinor: number
}): number =>
  r.status === "refunded" && r.refundedMinor === 0
    ? r.amountMinor
    : r.refundedMinor
type FailureMeta = { reason: string | null; at: string }
const failureOf = (
  meta: Record<string, unknown> | null
): FailureMeta | null => {
  const f = meta?.providerFailure as FailureMeta | undefined
  return f && typeof f.at === "string" ? f : null
}

/**
 * The stored reason is already bounded at the write (`failPayment`), but a row written before that
 * bound existed still has to fit the DTO, so the read applies the same cap (A5-01a).
 */
const failureReasonOf = (
  meta: Record<string, unknown> | null
): string | null => {
  const reason = failureOf(meta)?.reason
  return typeof reason === "string" && reason.length > 0
    ? truncateText(reason)
    : null
}

const toDto = ({ meta, ...r }: Row): PlatformPayment => ({
  ...r,
  refundedMinor: refundedSoFar(r),
  refundReason: refundOf(meta)?.reason ?? null,
  refundedAt: refundOf(meta)?.at ?? null,
  // What the gateway said when it failed the payment, kept on `payments.meta.providerFailure`.
  failureReason: failureReasonOf(meta),
  failedAt: failureOf(meta)?.at ?? null,
  status: r.status as PlatformPayment["status"],
  reviewedAt: iso(r.reviewedAt),
  createdAt: r.createdAt.toISOString(),
})

/** Payments, newest first, keyset paginated and searchable by organization (PA-R13). */
export async function listPlatformPayments(
  db: DB,
  query: PlatformPaymentListQuery
): Promise<R<PlatformPaymentList>> {
  const cursor = query.cursor ? decodeKeysetCursor(query.cursor) : null
  if (query.cursor && !cursor)
    return fail({ error: Code.INVALID_CURSOR, msg: "Invalid cursor" })

  const term = query.search
    ? `%${query.search.replace(/[\\%_]/g, "\\$&")}%`
    : null
  const conds = [
    query.status ? eq(payments.status, query.status) : undefined,
    term
      ? or(ilike(organizations.name, term), ilike(organizations.code, term))
      : undefined,
    cursor
      ? or(
          lt(payments.createdAt, cursor.createdAt),
          and(
            eq(payments.createdAt, cursor.createdAt),
            lt(payments.id, cursor.id)
          )
        )
      : undefined,
  ].filter((c) => c !== undefined)

  const rows = await rowsQuery(db)
    .where(and(...conds))
    .orderBy(desc(payments.createdAt), desc(payments.id))
    .limit(query.limit + 1)

  const page = rows.slice(0, query.limit)
  const last = page[page.length - 1]
  return ok({
    data: {
      items: page.map(toDto),
      nextCursor:
        rows.length > query.limit && last
          ? encodeKeysetCursor(last.createdAt, last.id)
          : null,
    },
  })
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

/**
 * Record a refund, ledger only (A5-01). Locks the row, so two clicks cannot both win. The same key
 * returns the payment unchanged; a new key refunds the amount asked for, or everything still
 * refundable when none is given. A partial refund leaves the payment `succeeded` and grows
 * `refunded_minor`; the payment turns `refunded` when the sum reaches the amount taken (#2139).
 */
export async function refundPlatformPayment(
  db: DB,
  admin: PlatformAdmin,
  id: string,
  input: PlatformRefundPayment,
  ctx: RequestContext
): Promise<R<PlatformPayment>> {
  let code: string | null = null
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        status: payments.status,
        meta: payments.meta,
        amountMinor: payments.amountMinor,
        refundedMinor: payments.refundedMinor,
      })
      .from(payments)
      .where(eq(payments.id, id))
      .for("update")
    if (!row) {
      code = Code.PAYMENT_NOT_FOUND
      return
    }
    const refunds = refundsOf(row.meta)
    // A retry of a refund already recorded changes nothing, whatever amount it carries.
    if (refunds.some((r) => r.key === input.idempotencyKey)) return
    if (row.status === "refunded") {
      // Fully refunded: nothing is left, and this key is not a retry of one of the refunds above.
      code = Code.REFUND_KEY_REUSED
      return
    }
    if (row.status !== "succeeded") {
      code = Code.PAYMENT_NOT_REFUNDABLE
      return
    }
    const refunded = refundedSoFar(row)
    const remaining = row.amountMinor - refunded
    const amount = input.amountMinor ?? remaining
    if (remaining <= 0 || amount > remaining) {
      code = Code.REFUND_AMOUNT_INVALID
      return
    }
    const at = new Date()
    const total = refunded + amount
    const entry: RefundMeta = {
      reason: input.reason,
      key: input.idempotencyKey,
      at: at.toISOString(),
      by: admin.id,
      amountMinor: amount,
    }
    // The guard is in the write, not only in the read above: the row moves only while the sum still
    // fits inside what was taken, so no two refunds can return more than the payment holds.
    const reserved = await tx
      .update(payments)
      .set({
        refundedMinor: sql`${payments.refundedMinor} + ${amount}`,
        status: total >= row.amountMinor ? "refunded" : "succeeded",
        meta: { ...row.meta, refund: entry, refunds: [...refunds, entry] },
        updatedAt: at,
      })
      .where(
        and(
          eq(payments.id, id),
          eq(payments.status, "succeeded"),
          sql`${payments.refundedMinor} + ${amount} <= ${payments.amountMinor}`
        )
      )
      .returning({ id: payments.id })
    if (reserved.length === 0) {
      code = Code.REFUND_AMOUNT_INVALID
      return
    }
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.PAYMENT_REFUNDED,
      resource: "platform-payment",
      resourceId: id,
      before: { status: "succeeded", refundedMinor: refunded },
      after: {
        reason: input.reason,
        amountMinor: amount,
        refundedMinor: total,
        ledgerOnly: true,
      },
      ipAddress: ctx.ipAddress,
    })
  })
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

export async function getLegalDetails(
  db: DB
): Promise<R<PlatformLegalDetails>> {
  return ok({ data: { details: await loadLegalDetails(db) } })
}

/** Set the legal details printed on receipts. Empty fields are dropped. Audited. */
export async function setLegalDetails(
  db: DB,
  admin: PlatformAdmin,
  input: LegalDetails,
  ctx: RequestContext
): Promise<R<PlatformLegalDetails>> {
  const parsed = LegalDetailsSchema.safeParse(input)
  if (!parsed.success) return failCode(Code.BANK_DETAILS_INVALID)
  const clean = Object.fromEntries(
    Object.entries(parsed.data).filter(([, v]) => v)
  ) as LegalDetails
  const before = await loadLegalDetails(db)
  await db.transaction(async (tx) => {
    await tx
      .insert(platformSettings)
      .values({
        key: LEGAL_DETAILS_SETTING_KEY,
        value: clean,
        updatedBy: admin.id,
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: clean, updatedBy: admin.id, updatedAt: new Date() },
      })
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.LEGAL_DETAILS_UPDATED,
      resource: "platform-payment-provider",
      resourceId: LEGAL_DETAILS_SETTING_KEY,
      before: { legalName: before.legalName ?? null },
      after: { legalName: clean.legalName ?? null },
      ipAddress: ctx.ipAddress,
    })
  })
  return ok({ data: { details: clean } })
}

const SECRET_KEY =
  /secret|token|password|signature|hmac|card|pan|cvv|authorization|key/i

/** Replace the value of any key that looks like a secret, at any depth (PA-R11). */
export const redactPayload = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(redactPayload)
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [
        k,
        SECRET_KEY.test(k) ? "[redacted]" : redactPayload(x),
      ])
    )
  // A payload string is third-party input too: keep the ledger view to a readable length.
  if (typeof v === "string") return truncateText(v)
  return v
}

/** Replay one failed or unmatched gateway event through the normal handler (A5-03). Audited. */
export async function replayPlatformProviderEvent(
  db: DB,
  admin: PlatformAdmin,
  id: string,
  ctx: RequestContext
): Promise<R<PlatformProviderEvent>> {
  const r = await db.transaction(async (tx) => {
    const res = await replayProviderEvent(tx, id)
    if (res.ok)
      await writePlatformAudit(tx, {
        adminId: admin.id,
        action: PLATFORM_AUDIT_ACTIONS.PROVIDER_EVENT_REPLAYED,
        resource: "platform-provider-event",
        resourceId: id,
        before: { outcome: res.before },
        after: { outcome: res.outcome },
        ipAddress: ctx.ipAddress,
      })
    return res
  })
  if (!r.ok) return failCode(r.code)
  const [row] = await db
    .select()
    .from(providerEvents)
    .where(eq(providerEvents.id, id))
  return ok({
    data: {
      id: row!.id,
      provider: row!.provider,
      eventId: row!.eventId,
      type: row!.type,
      outcome: row!.outcome,
      error: row!.error,
      receivedAt: row!.receivedAt.toISOString(),
      processedAt: iso(row!.processedAt),
      payload: redactPayload(row!.payload) as Record<string, unknown>,
    },
  })
}

export async function listProviderEvents(
  db: DB,
  query: PlatformProviderEventListQuery
): Promise<R<PlatformProviderEventList>> {
  const rows = await db
    .select()
    .from(providerEvents)
    .where(
      and(
        query.provider
          ? eq(providerEvents.provider, query.provider)
          : undefined,
        query.outcome ? eq(providerEvents.outcome, query.outcome) : undefined
      )
    )
    .orderBy(desc(providerEvents.receivedAt))
    .limit(query.limit)
  return ok({
    data: {
      items: rows.map((r) => ({
        id: r.id,
        provider: r.provider,
        eventId: r.eventId,
        type: r.type,
        outcome: r.outcome,
        error: r.error,
        receivedAt: r.receivedAt.toISOString(),
        processedAt: iso(r.processedAt),
        payload: redactPayload(r.payload) as Record<string, unknown>,
      })),
    },
  })
}

/* ------------------------------------------------------------------ invoices */

const invoiceRows = (db: DB) =>
  db
    .select({
      id: invoices.id,
      orgId: invoices.orgId,
      orgName: organizations.name,
      orgCode: organizations.code,
      number: invoices.number,
      status: invoices.status,
      currency: invoices.currency,
      subtotalMinor: invoices.subtotalMinor,
      taxMinor: invoices.taxMinor,
      totalMinor: invoices.totalMinor,
      amountPaidMinor: invoices.amountPaidMinor,
      provider: invoices.provider,
      issuedAt: invoices.issuedAt,
      dueAt: invoices.dueAt,
      paidAt: invoices.paidAt,
      voidedAt: invoices.voidedAt,
      createdAt: invoices.createdAt,
    })
    .from(invoices)
    .innerJoin(organizations, eq(organizations.id, invoices.orgId))

const toInvoiceDto = (r: Awaited<ReturnType<typeof invoiceRows>>[number]) =>
  ({
    ...r,
    status: r.status as PlatformInvoice["status"],
    taxMinor: r.taxMinor ?? 0,
    amountPaidMinor: r.amountPaidMinor ?? 0,
    issuedAt: iso(r.issuedAt),
    dueAt: iso(r.dueAt),
    paidAt: iso(r.paidAt),
    voidedAt: iso(r.voidedAt),
    createdAt: r.createdAt.toISOString(),
  }) satisfies PlatformInvoice

export async function listPlatformInvoices(
  db: DB,
  query: PlatformInvoiceListQuery
): Promise<R<PlatformInvoiceList>> {
  const rows = await invoiceRows(db)
    .where(
      and(
        query.status ? eq(invoices.status, query.status) : undefined,
        query.orgId ? eq(invoices.orgId, query.orgId) : undefined
      )
    )
    .orderBy(desc(invoices.createdAt))
    .limit(query.limit)
  return ok({ data: { items: rows.map(toInvoiceDto) } })
}

/**
 * Void an open invoice with no money against it (A5-04). Refused while a payment waits for review,
 * so a confirm cannot land on a void invoice. Already void returns unchanged. Audited with the reason.
 */
export async function voidPlatformInvoice(
  db: DB,
  admin: PlatformAdmin,
  id: string,
  input: PlatformVoidInvoice,
  ctx: RequestContext
): Promise<R<PlatformInvoice>> {
  let code: string | null = null
  try {
    await db.transaction(async (tx) => {
      const [inv] = await tx
        .select({ status: invoices.status })
        .from(invoices)
        .where(eq(invoices.id, id))
        .for("update")
      if (!inv) {
        code = Code.INVOICE_NOT_FOUND
        return
      }
      if (inv.status === "void") return
      const [pending] = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(and(eq(payments.invoiceId, id), eq(payments.status, "pending")))
        .limit(1)
      if (pending) {
        code = Code.INVOICE_HAS_PENDING_PAYMENT
        return
      }
      await voidInvoice(tx, id)
      await writePlatformAudit(tx, {
        adminId: admin.id,
        action: PLATFORM_AUDIT_ACTIONS.INVOICE_VOIDED,
        resource: "platform-invoice",
        resourceId: id,
        before: { status: inv.status },
        after: { status: "void", reason: input.reason },
        ipAddress: ctx.ipAddress,
      })
    })
  } catch (e) {
    code = invoiceCode(e)
    if (!code) throw e
  }
  if (code) return failCode(code)
  const [row] = await invoiceRows(db).where(eq(invoices.id, id))
  return row
    ? ok({ data: toInvoiceDto(row) })
    : failCode(Code.INVOICE_NOT_FOUND)
}
