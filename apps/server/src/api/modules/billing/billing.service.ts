import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"
import {
  invoiceLines,
  invoices,
  organizations,
  paymentProviders,
  planPrices,
  planVersions,
  payments,
  plans,
  subscriptions,
  type DB,
} from "@avuny/db"
import {
  BillingErrorCode as Code,
  SUBSCRIPTION_LIVE_STATUSES,
  type BillingInvoice,
  type BillingOverview,
  type BillingReceipt,
  type BillingPlan,
  type BillingProvider,
  type GatewayCheckoutBody,
  type SubmitTransferBody,
  type TransferCheckoutBody,
} from "@avuny/contracts/entitlement"
import {
  createGatewayCheckout,
  createTransferCheckout,
  gatewayFactories,
  loadLifecyclePolicy,
  resolveGateway,
  type BillingMode,
  InvoiceError,
  loadBankTransferDetails,
  loadLegalDetails,
  submitPayment,
  transitionSubscription,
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
  // A dead subscription is still the organisation's subscription (#1922): without it the shell has
  // nothing to read, so a lapsed trial showed no notice at all while its writes were being refused.
  // The newest dead row is what the screen explains; a live one always wins.
  const dead = subs.find(
    (s) => s.sub.status === "canceled" || s.sub.status === "expired"
  )
  const current = live ?? dead
  const graceEnd =
    live?.sub.status === "past_due" && live.sub.pastDueSince
      ? new Date(
          live.sub.pastDueSince.getTime() +
            (await loadLifecyclePolicy(db)).graceDays * 86_400_000
        )
      : null
  return ok({
    data: {
      subscription: current
        ? {
            planId: current.sub.planId,
            planName: current.planName,
            status: current.sub.status,
            currentPeriodEnd: iso(current.sub.currentPeriodEnd),
            trialEndsAt: iso(current.sub.trialEndsAt),
            trialLapsedAt: iso(current.sub.trialLapsedAt),
            graceEndsAt: iso(graceEnd),
            cancelAtPeriodEnd: current.sub.cancelAtPeriodEnd,
          }
        : null,
      invoices: await toInvoiceDtos(db, orgId),
      bankTransfer: await loadBankTransferDetails(db),
      providers: await listBuyerProviders(db, orgId, billingMode()),
    },
  })
}

/**
 * #1060: the receipt select reads `name` from both the joined plan and the joined
 * organization. Every joined column here carries an explicit output name so the
 * generated SQL has one unambiguous label per column, per the joined-select rule in
 * AGENTS.md.
 */
export const receiptSelect = {
  inv: invoices,
  planName: sql<string | null>`${plans.name}`.as("plan_name"),
  orgName: sql<string>`${organizations.name}`.as("org_name"),
  orgCode: sql<string>`${organizations.code}`.as("org_code"),
}

/**
 * Receipt for a paid invoice of this organization. Another organization's invoice, or one that is
 * not paid, is "not found". Seller details come from the admin app setting and may be empty.
 */
export async function getBillingReceipt(
  db: DB,
  orgId: string,
  invoiceId: string
): Promise<R<BillingReceipt>> {
  const [row] = await db
    .select(receiptSelect)
    .from(invoices)
    .innerJoin(organizations, eq(organizations.id, invoices.orgId))
    .leftJoin(plans, eq(plans.id, invoices.planId))
    .where(and(eq(invoices.id, invoiceId), eq(invoices.orgId, orgId)))
  if (!row || row.inv.status !== "paid") return failCode(Code.INVOICE_NOT_FOUND)
  const [pay] = await db
    .select()
    .from(payments)
    .where(
      and(eq(payments.invoiceId, invoiceId), eq(payments.status, "succeeded"))
    )
    .orderBy(desc(payments.createdAt))
    .limit(1)
  const lines = await db
    .select()
    .from(invoiceLines)
    .where(eq(invoiceLines.invoiceId, invoiceId))
    .orderBy(asc(invoiceLines.sort))
  const { inv } = row
  return ok({
    data: {
      number: inv.number,
      currency: inv.currency,
      subtotalMinor: inv.subtotalMinor,
      taxMinor: inv.taxMinor ?? 0,
      totalMinor: inv.totalMinor,
      amountPaidMinor: inv.amountPaidMinor ?? 0,
      issuedAt: iso(inv.issuedAt),
      paidAt: iso(inv.paidAt),
      planName: row.planName ?? null,
      paymentMethod: pay?.provider ?? inv.provider ?? null,
      paymentReference: pay?.transferReference ?? null,
      buyer: { name: row.orgName, code: row.orgCode },
      seller: await loadLegalDetails(db),
      lines: lines.map((l) => ({
        description: l.description,
        quantity: l.quantity,
        unitAmountMinor: l.unitAmountMinor,
        amountMinor: l.amountMinor,
      })),
    },
  })
}

/**
 * The statuses a buyer may cancel from. `created` is excluded on purpose (#1736): it is the row
 * creation attaches so an organisation has something to stand on, not a subscription anybody
 * bought. Offering a cancel verb for it would describe something the buyer never had, and under
 * the flip - an organisation with no live subscription resolves with no modules - it would be a
 * one-click route to a locked organisation with no way back. A buyer who wants out wants
 * organisation deletion, which does not exist yet; that gap is recorded against #1736.
 */
const CANCELLABLE_SUBSCRIPTION_STATUSES = SUBSCRIPTION_LIVE_STATUSES.filter(
  (status) => status !== "created"
)

/**
 * The buyer cancels at the end of the paid period (access stays until then) or takes it back.
 * Nothing is refunded or cut off early here; the lifecycle machine decides what is allowed.
 */
export async function changeCancellation(
  db: DB,
  orgId: string,
  action: "cancel" | "resume"
): Promise<R<BillingOverview>> {
  const code = await db.transaction(async (tx) => {
    const [live] = await tx
      .select({ id: subscriptions.id })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.orgId, orgId),
          inArray(subscriptions.status, [...CANCELLABLE_SUBSCRIPTION_STATUSES])
        )
      )
      .orderBy(desc(subscriptions.createdAt))
      .limit(1)
    if (!live) return Code.NO_LIVE_SUBSCRIPTION
    const r = await transitionSubscription(
      tx,
      live.id,
      {
        type: action === "cancel" ? "cancel_requested" : "resume_requested",
        at: new Date(),
      },
      { cause: `buyer_${action}` }
    )
    if (!r.ok)
      return r.code === "INVALID_TRANSITION"
        ? Code.INVALID_TRANSITION
        : Code.NO_LIVE_SUBSCRIPTION
    return null
  })
  if (code) return failCode(code)
  return getBillingOverview(db, orgId)
}

export const billingMode = (): BillingMode =>
  process.env.BILLING_MODE === "live" ? "live" : "test"

/**
 * Gateways the admin switched on for this buyer's country and currency. A row whose adapter does
 * not exist in code is left out, so the buyer never sees a choice that cannot work. Manual transfer
 * is a row with no adapter and is shown only once bank details exist.
 */
export async function listBuyerProviders(
  db: DB,
  orgId: string,
  mode: BillingMode,
  currency?: string
): Promise<BillingProvider[]> {
  const [org] = await db
    .select({ country: organizations.countryCode })
    .from(organizations)
    .where(eq(organizations.id, orgId))
  const rows = await db
    .select()
    .from(paymentProviders)
    .where(
      and(
        eq(paymentProviders.environment, mode),
        eq(paymentProviders.isEnabled, true)
      )
    )
    .orderBy(asc(paymentProviders.sort))
  const bank = await loadBankTransferDetails(db)
  const out: BillingProvider[] = []
  for (const r of rows) {
    if (
      r.countries.length > 0 &&
      (!org?.country || !r.countries.includes(org.country))
    )
      continue
    if (currency && r.currencies.length > 0 && !r.currencies.includes(currency))
      continue
    if (r.code === "manual_transfer") {
      if (bank)
        out.push({
          code: r.code,
          name: r.name,
          kind: "manual_transfer",
          currencies: r.currencies,
        })
    } else if (gatewayFactories[r.code]) {
      out.push({
        code: r.code,
        name: r.name,
        kind: "redirect",
        currencies: r.currencies,
      })
    }
  }
  return out
}

/** Open a hosted checkout at an enabled gateway. Paid access starts only on its confirmed webhook. */
export async function startGatewayCheckout(
  db: DB,
  orgId: string,
  body: GatewayCheckoutBody,
  returnBase: string
): Promise<R<{ invoice: BillingInvoice; redirectUrl: string }>> {
  const mode = billingMode()
  const allowed = await listBuyerProviders(db, orgId, mode, body.currency)
  if (!allowed.some((p) => p.code === body.provider && p.kind === "redirect"))
    return failCode(Code.GATEWAY_UNAVAILABLE)
  const g = await resolveGateway(
    db,
    process.env,
    gatewayFactories,
    body.provider,
    mode
  )
  if (!g.ok) return failCode(Code.GATEWAY_UNAVAILABLE)
  const [org] = await db
    .select({ name: organizations.name, country: organizations.countryCode })
    .from(organizations)
    .where(eq(organizations.id, orgId))
  const r = await db.transaction((tx) =>
    createGatewayCheckout(tx, g.provider, {
      orgId,
      planId: body.planId,
      currency: body.currency,
      interval: body.interval,
      successUrl: `${returnBase}/billing?paid=1`,
      cancelUrl: `${returnBase}/billing`,
      buyer: { name: org?.name, country: org?.country ?? undefined },
    })
  )
  if (!r.ok) return failCode(r.code)
  const invoice = (await toInvoiceDtos(db, orgId)).find(
    (i) => i.id === r.invoiceId
  )
  if (!invoice) return failCode(Code.INVOICE_NOT_FOUND)
  return ok({ data: { invoice, redirectUrl: r.redirectUrl } })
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

/** Public, purchasable plans with their active prices (published versions only). */
export async function listBuyerPlans(
  db: DB
): Promise<R<{ plans: BillingPlan[] }>> {
  const planRows = await db
    .select()
    .from(plans)
    .where(and(eq(plans.isPublic, true), eq(plans.isPurchasable, true)))
    .orderBy(asc(plans.tier), asc(plans.name))
  const priceRows = await db
    .select({
      planId: planVersions.planId,
      currency: planPrices.currency,
      interval: planPrices.interval,
      amountMinor: planPrices.amountMinor,
    })
    .from(planPrices)
    .innerJoin(planVersions, eq(planVersions.id, planPrices.planVersionId))
    .where(
      and(eq(planVersions.status, "published"), eq(planPrices.isActive, true))
    )
  return ok({
    data: {
      plans: planRows.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        tier: p.tier,
        prices: priceRows
          .filter((r) => r.planId === p.id)
          .map((r) => ({
            currency: r.currency,
            interval: r.interval as "monthly" | "yearly",
            amountMinor: r.amountMinor,
          })),
      })),
    },
  })
}
