import { and, desc, eq } from "drizzle-orm"
import { invoices, payments, plans, subscriptions, type DB } from "@avuny/db"
import {
  BillingErrorCode as Code,
  type BillingInvoice,
  type BillingOverview,
  type SubmitTransferBody,
  type TransferCheckoutBody,
} from "@avuny/contracts/entitlement"
import {
  createTransferCheckout,
  InvoiceError,
  loadBankTransferDetails,
  submitPayment,
} from "@avuny/entitlements"
import { fail, ok, type Result } from "@avuny/utils"

type R<T> = Result<T>
const iso = (d: Date | null) => (d ? d.toISOString() : null)
const failCode = (code: string) => fail({ error: code, msg: code })

/** The newest transfer on each invoice decides what the buyer sees (pending, confirmed or rejected). */
async function toInvoiceDtos(db: DB, orgId: string): Promise<BillingInvoice[]> {
  const rows = await db
    .select({ inv: invoices, planName: plans.name })
    .from(invoices)
    .leftJoin(plans, eq(plans.id, invoices.planId))
    .where(and(eq(invoices.orgId, orgId)))
    .orderBy(desc(invoices.createdAt))
    .limit(100)
  const pays = await db
    .select()
    .from(payments)
    .where(eq(payments.orgId, orgId))
    .orderBy(desc(payments.createdAt))
  const latest = new Map<string, (typeof pays)[number]>()
  for (const p of pays) if (!latest.has(p.invoiceId)) latest.set(p.invoiceId, p)
  return rows
    .filter((r) => r.inv.status !== "draft")
    .map(({ inv, planName }) => {
      const p = latest.get(inv.id)
      return {
        id: inv.id,
        number: inv.number,
        status: inv.status as BillingInvoice["status"],
        currency: inv.currency,
        totalMinor: inv.totalMinor,
        amountPaidMinor: inv.amountPaidMinor,
        planName,
        issuedAt: iso(inv.issuedAt),
        dueAt: iso(inv.dueAt),
        paidAt: iso(inv.paidAt),
        transferStatus:
          p &&
          (p.status === "pending" ||
            p.status === "succeeded" ||
            p.status === "rejected")
            ? p.status
            : null,
        transferRejectReason: p?.rejectReason ?? null,
      }
    })
}

export async function getBillingOverview(
  db: DB,
  orgId: string
): Promise<R<BillingOverview>> {
  const subs = await db
    .select({ sub: subscriptions, planName: plans.name })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(eq(subscriptions.orgId, orgId))
    .orderBy(desc(subscriptions.createdAt))
  const live = subs.find((s) =>
    ["created", "trialing", "active", "past_due", "canceling"].includes(
      s.sub.status
    )
  )
  return ok({
    data: {
      subscription: live
        ? {
            planName: live.planName,
            status: live.sub.status,
            currentPeriodEnd: iso(live.sub.currentPeriodEnd),
            trialEndsAt: iso(live.sub.trialEndsAt),
          }
        : null,
      invoices: await toInvoiceDtos(db, orgId),
      bankTransfer: await loadBankTransferDetails(db),
    },
  })
}

export async function startTransferCheckout(
  db: DB,
  orgId: string,
  body: TransferCheckoutBody
): Promise<
  R<{ invoice: BillingInvoice; bankTransfer: BillingOverview["bankTransfer"] }>
> {
  const r = await db.transaction((tx) =>
    createTransferCheckout(tx, { orgId, ...body })
  )
  if (!r.ok) return failCode(r.code)
  const invoice = (await toInvoiceDtos(db, orgId)).find(
    (i) => i.id === r.invoiceId
  )
  if (!invoice) return failCode(Code.INVOICE_NOT_FOUND)
  return ok({
    data: { invoice, bankTransfer: await loadBankTransferDetails(db) },
  })
}

/** The buyer says "I sent the money". It waits for a billing admin to confirm it (A5-02). */
export async function submitTransfer(
  db: DB,
  userId: string,
  orgId: string,
  invoiceId: string,
  body: SubmitTransferBody
): Promise<R<BillingInvoice>> {
  const [inv] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.orgId, orgId)))
  if (!inv) return failCode(Code.INVOICE_NOT_FOUND)
  if (inv.status !== "open") return failCode(Code.INVOICE_NOT_OPEN)
  const pending = await db
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(eq(payments.invoiceId, invoiceId), eq(payments.status, "pending"))
    )
  if (pending.length > 0) return failCode(Code.TRANSFER_ALREADY_SUBMITTED)
  try {
    await db.transaction((tx) =>
      submitPayment(tx, {
        invoiceId,
        provider: "manual_transfer",
        idempotencyKey: `transfer:${invoiceId}:${body.reference.toLowerCase()}`,
        transferReference: body.reference,
        proofFileKey: body.proofUrl ?? null,
        submittedBy: userId,
      })
    )
  } catch (e) {
    if (e instanceof InvoiceError) return failCode(Code.INVOICE_NOT_OPEN)
    throw e
  }
  const dto = (await toInvoiceDtos(db, orgId)).find((i) => i.id === invoiceId)
  return dto ? ok({ data: dto }) : failCode(Code.INVOICE_NOT_FOUND)
}
