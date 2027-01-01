import { loadTestEnv, assertSafeTestDatabase } from "./env.js"

/**
 * Test process only, never mounted as an HTTP endpoint (#1546). Uses the same test DB guard as the
 * features fixture: the capture harness creates its organization through the tenant API, and no
 * tenant endpoint creates plan prices or payment providers, so the priced currency is written here.
 *
 * Why the Billing screen photographs without a currency selector or pay buttons without this: the
 * test database's reference seed (`seedReferenceData`) syncs the system plans but no plan prices
 * and no payment providers, so every plan the billing overview lists is unpriced and no provider
 * accepts anything. The screen is not broken; the capture database simply has nothing payable to
 * draw, and #1546 is exactly the claim that a priced, payable currency is offered.
 *
 * One public, purchasable plan with a published version, a USD monthly price and the enabled
 * `fake` gateway accepting USD: the smallest set that makes the selector and a pay button render.
 * Idempotent, because the settings capture group may run more than once against one database.
 */
loadTestEnv()
assertSafeTestDatabase(process.env.DATABASE_URL ?? "")

const { db } = await import("../db.js")
const {
  invoiceLines,
  invoices,
  organizations,
  paymentProviders,
  payments,
  planPrices,
  plans,
  planVersions,
  subscriptions,
} = await import("@avuny/db")
const { and, eq, inArray } = await import("drizzle-orm")

const [plan] = await db
  .insert(plans)
  .values({
    code: "capture_billing",
    name: "Capture Billing",
    tier: 5,
    isPublic: true,
    isPurchasable: true,
  })
  .onConflictDoUpdate({
    target: plans.code,
    set: { name: "Capture Billing", isPublic: true, isPurchasable: true },
  })
  .returning()
if (!plan)
  throw new Error("billing capture fixture: plan upsert returned no row")

const [version] = await db
  .insert(planVersions)
  .values({
    planId: plan.id,
    version: 1,
    status: "published",
    publishedAt: new Date(),
    reason: "billing capture fixture (#1546)",
  })
  .onConflictDoUpdate({
    target: [planVersions.planId, planVersions.version],
    set: { status: "published", publishedAt: new Date() },
  })
  .returning()
if (!version)
  throw new Error("billing capture fixture: version upsert returned no row")

await db
  .insert(planPrices)
  .values({
    planVersionId: version.id,
    currency: "USD",
    interval: "monthly",
    amountMinor: 1900,
    isActive: true,
  })
  .onConflictDoUpdate({
    target: [
      planPrices.planVersionId,
      planPrices.currency,
      planPrices.interval,
    ],
    set: { amountMinor: 1900, isActive: true },
  })

await db
  .insert(paymentProviders)
  .values({
    code: "fake",
    name: "Fake gateway",
    environment: "test",
    isEnabled: true,
    currencies: ["USD"],
  })
  .onConflictDoUpdate({
    target: [paymentProviders.code, paymentProviders.environment],
    set: { name: "Fake gateway", isEnabled: true, currencies: ["USD"] },
  })

// Fail loudly here rather than photographing the unpriced state again: the whole point of the
// fixture is that a priced currency a provider accepts now exists for the screen to offer.
const [price] = await db
  .select()
  .from(planPrices)
  .where(
    and(
      eq(planPrices.planVersionId, version.id),
      eq(planPrices.currency, "USD"),
      eq(planPrices.interval, "monthly"),
      eq(planPrices.isActive, true)
    )
  )
const [provider] = await db
  .select()
  .from(paymentProviders)
  .where(
    and(
      eq(paymentProviders.code, "fake"),
      eq(paymentProviders.environment, "test"),
      eq(paymentProviders.isEnabled, true)
    )
  )
if (!price || !provider?.currencies.includes("USD")) {
  throw new Error(
    `billing capture fixture: expected an active USD price and an enabled USD provider, got price=${JSON.stringify(price ?? null)} provider=${JSON.stringify(provider ?? null)}`
  )
}
console.log(
  `billing capture fixture: USD price ${price.amountMinor} on plan ${plan.code}, fake gateway accepts USD`
)

/**
 * #2205: one **paid** invoice on the organization the capture is photographing, with two lines and a
 * succeeded payment. The receipt dialog is behind the Receipt action on a paid invoice row, and no
 * tenant endpoint issues or pays an invoice by itself, so the row is written here.
 *
 * Opt-in by environment: the settings capture group runs this fixture for the priced currency alone
 * and passes no organization, and nothing is inserted for it.
 */
const paidInvoiceOrgId = process.env.CAPTURE_PAID_INVOICE_ORG_ID
if (paidInvoiceOrgId) {
  const tag = Date.now().toString(36)
  const number = `CAP-${tag}`
  // 1900 + 1900 = 3800 subtotal, 190 tax, 3990 total: the invoice check constraint is
  // total = subtotal + tax, and each line's amount = unit x quantity.
  const subtotalMinor = 3800
  const taxMinor = 190
  const totalMinor = subtotalMinor + taxMinor
  const [invoice] = await db
    .insert(invoices)
    .values({
      orgId: paidInvoiceOrgId,
      planId: plan.id,
      number,
      status: "paid",
      currency: "USD",
      subtotalMinor,
      taxMinor,
      totalMinor,
      amountPaidMinor: totalMinor,
      issuedAt: new Date(),
      dueAt: new Date(),
      paidAt: new Date(),
      provider: "fake",
    })
    .returning()
  if (!invoice)
    throw new Error(
      "billing capture fixture: paid invoice insert returned no row"
    )
  await db.insert(invoiceLines).values([
    {
      invoiceId: invoice.id,
      description: `${plan.name} monthly`,
      quantity: 1,
      unitAmountMinor: 1900,
      amountMinor: 1900,
      sort: 0,
    },
    {
      invoiceId: invoice.id,
      description: "Additional workspace",
      quantity: 2,
      unitAmountMinor: 950,
      amountMinor: 1900,
      sort: 1,
    },
  ])
  await db.insert(payments).values({
    orgId: paidInvoiceOrgId,
    invoiceId: invoice.id,
    provider: "fake",
    status: "succeeded",
    amountMinor: totalMinor,
    currency: "USD",
    idempotencyKey: `capture-paid-${tag}`,
  })
  console.log(
    `billing capture paid invoice: ${JSON.stringify({ invoiceId: invoice.id, number })}`
  )
}

/**
 * #2253: the capture organization's subscription put into its trial, so Settings -> Billing can be
 * photographed with the Trial badge and the trial end date the screen shows for a trialing
 * subscription. The capture organization is created through the tenant API and lands on the e2e
 * default Max plan, active rather than trialing, so the ordinary billing capture shows neither -
 * and no tenant endpoint starts a trial on an organization that already has a live subscription.
 *
 * Opt-in by environment, like the paid invoice above: only the billing-trial capture passes an
 * organization, and the plan is left as it is - a trialing Max plan photographs the same badge and
 * date a trialing Pro plan would. The live statuses are the partial unique index's set, so this
 * updates the one live row and never a canceled or expired row kept as history.
 */
const trialingOrgId = process.env.CAPTURE_TRIALING_ORG_ID
if (trialingOrgId) {
  const trialEndsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
  const [subscription] = await db
    .update(subscriptions)
    .set({ status: "trialing", trialEndsAt, updatedAt: new Date() })
    .where(
      and(
        eq(subscriptions.orgId, trialingOrgId),
        inArray(subscriptions.status, [
          "created",
          "trialing",
          "active",
          "past_due",
          "canceling",
        ])
      )
    )
    .returning()
  if (!subscription)
    throw new Error(
      `billing capture fixture: no live subscription row for organization ${trialingOrgId} to put on trial`
    )
  console.log(
    `billing capture trialing subscription: ${JSON.stringify({ subscriptionId: subscription.id, trialEndsAt: trialEndsAt.toISOString() })}`
  )
}

/**
 * #2268: this organization suspended, with its trial lapsed - the exact shape the issue was filed
 * from, so the shell banner can be photographed saying suspended/contact-support with no Renew
 * action instead of the trial-ended sentence. The banner reads the organization status (the field
 * the server derives the suspended access state from, #2265), and suspension outranks the lapsed
 * subscription; neither half can be arranged through the tenant API - suspension is a platform
 * admin act, and no tenant endpoint lapses a trial on demand - so both rows are written here,
 * against the same guarded test database as the modes above.
 *
 * Opt-in by environment, like the trialing mode: only the suspended-banner capture passes an
 * organization. The live subscription row is the one canceled (the partial unique index's live
 * set), with `trial_lapsed_at` set so the pre-fix banner would have said trial-ended: if
 * suspension ever stops outranking that state, this capture's assertion fails instead of
 * photographing the wrong sentence.
 */
const suspendedOrgId = process.env.CAPTURE_SUSPENDED_ORG_ID
if (suspendedOrgId) {
  const now = new Date()
  const [organization] = await db
    .update(organizations)
    .set({ status: "suspended", updatedAt: now })
    .where(eq(organizations.id, suspendedOrgId))
    .returning()
  if (!organization)
    throw new Error(
      `billing capture fixture: no organization ${suspendedOrgId} to suspend`
    )
  const [subscription] = await db
    .update(subscriptions)
    .set({
      status: "canceled",
      trialLapsedAt: now,
      canceledAt: now,
      cancelAtPeriodEnd: false,
      updatedAt: now,
    })
    .where(
      and(
        eq(subscriptions.orgId, suspendedOrgId),
        inArray(subscriptions.status, [
          "created",
          "trialing",
          "active",
          "past_due",
          "canceling",
        ])
      )
    )
    .returning()
  if (!subscription)
    throw new Error(
      `billing capture fixture: no live subscription row for organization ${suspendedOrgId} to lapse`
    )
  console.log(
    `billing capture suspended organization: ${JSON.stringify({ organizationId: organization.id, status: organization.status, subscriptionId: subscription.id })}`
  )
}

process.exit(0)
