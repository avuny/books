import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import type {
  BillingInvoice,
  BillingOverview,
} from "@avuny/contracts/entitlement"
import {
  NEW_ORG_DEFAULTS_SETTING_KEY,
  activatePaidInvoice,
  confirmPayment,
} from "@avuny/entitlements"
import {
  payments,
  planPrices,
  planVersions,
  plans,
  platformSettings,
  subscriptions,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "./test-support/index.js"

/** Buyer side of manual bank transfer: checkout, submit, then a billing admin confirms (real database). */
describe("billing by bank transfer (integration)", () => {
  let t: TestApp
  let db: typeof import("./db.js").db
  let planId: string
  const tag = `bt${Date.now()}`

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("./db.js")).db
    const [p] = await db
      .insert(plans)
      .values({
        code: `pro_${tag}`,
        name: `Pro ${tag}`,
        tier: 5,
        isPublic: true,
        isPurchasable: true,
      })
      .returning()
    planId = p!.id
    const [v] = await db
      .insert(planVersions)
      .values({
        planId,
        version: 1,
        status: "published",
        publishedAt: new Date(),
      })
      .returning()
    await db.insert(planPrices).values({
      planVersionId: v!.id,
      currency: "EGP",
      interval: "monthly",
      amountMinor: 90000,
    })
    await db
      .insert(platformSettings)
      .values({
        key: "billing.bank_transfer",
        value: {
          bankName: "Test Bank",
          accountName: "Avuny",
          accountNumber: "123",
        },
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: {
          value: {
            bankName: "Test Bank",
            accountName: "Avuny",
            accountNumber: "123",
          },
        },
      })
  })

  it("rejects unauthenticated requests", async () => {
    const id = "00000000-0000-0000-0000-000000000000"
    expectFailure(await t.anonymous.get(`/billing/organizations/${id}`), 401)
  })

  it("issues one invoice, takes a transfer once, and activates the plan when confirmed", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/billing/organizations/${org.id}`
    const body = { planId, currency: "EGP", interval: "monthly" }

    const first = expectOk(
      await owner.api.post<{ invoice: BillingInvoice }>(
        `${base}/transfer-checkout`,
        { json: body }
      ),
      200
    )
    expect(first.invoice).toMatchObject({
      status: "open",
      totalMinor: 90000,
      planName: `Pro ${tag}`,
    })
    expect(first.invoice.number).toMatch(/^INV-\d{6}$/)
    const again = expectOk(
      await owner.api.post<{ invoice: BillingInvoice }>(
        `${base}/transfer-checkout`,
        { json: body }
      ),
      200
    )
    expect(again.invoice.id).toBe(first.invoice.id)

    expectFailure(
      await owner.api.post(`${base}/transfer-checkout`, {
        json: { ...body, currency: "USD" },
      }),
      422,
      "PRICE_NOT_FOUND"
    )

    const sent = expectOk(
      await owner.api.post<BillingInvoice>(
        `${base}/invoices/${first.invoice.id}/transfer`,
        {
          json: { reference: "TRX-4411" },
        }
      ),
      200
    )
    expect(sent.transferStatus).toBe("pending")
    expectFailure(
      await owner.api.post(`${base}/invoices/${first.invoice.id}/transfer`, {
        json: { reference: "TRX-4412" },
      }),
      409,
      "TRANSFER_ALREADY_SUBMITTED"
    )

    const [pay] = await db
      .select()
      .from(payments)
      .where(and(eq(payments.invoiceId, first.invoice.id)))
    expectFailure(
      await owner.api.get(`${base}/invoices/${first.invoice.id}/receipt`),
      404,
      "INVOICE_NOT_FOUND"
    )
    await db.transaction(async (tx) => {
      const s = await confirmPayment(tx, pay!.id)
      expect(s.invoicePaid).toBe(true)
      await activatePaidInvoice(tx, s.invoiceId)
    })
    const receiptUrl = `${base}/invoices/${first.invoice.id}/receipt`
    const receipt = expectOk(
      await owner.api.get<{
        number: string
        totalMinor: number
        buyer: { code: string }
        seller: Record<string, string>
        lines: { amountMinor: number }[]
      }>(receiptUrl),
      200
    )
    expect(receipt).toMatchObject({
      number: first.invoice.number,
      totalMinor: 90000,
      seller: {},
    })
    expect(receipt.buyer.code).toBeTruthy()
    expect(receipt.lines.length).toBeGreaterThan(0)
    const subs = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.orgId, org.id))
    const live = subs.filter((s) =>
      ["active", "trialing", "created"].includes(s.status)
    )
    expect(live).toHaveLength(1)
    expect(live[0]).toMatchObject({ planId, status: "active" })

    const view = expectOk(await owner.api.get<BillingOverview>(base), 200)
    expect(view.subscription).toMatchObject({
      planName: `Pro ${tag}`,
      status: "active",
    })
    expect(view.invoices[0]).toMatchObject({
      status: "paid",
      transferStatus: "succeeded",
    })
    expect(view.bankTransfer?.bankName).toBe("Test Bank")
  })

  it("lets a bought plan cancel at period end and take it back", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/billing/organizations/${org.id}`
    const inv = expectOk(
      await owner.api.post<{ invoice: BillingInvoice }>(
        `${base}/transfer-checkout`,
        { json: { planId, currency: "EGP", interval: "monthly" } }
      ),
      200
    )
    await owner.api.post(`${base}/invoices/${inv.invoice.id}/transfer`, {
      json: { reference: "TRX-CANCEL" },
    })
    const [pay] = await db
      .select()
      .from(payments)
      .where(eq(payments.invoiceId, inv.invoice.id))
    await db.transaction(async (tx) => {
      const s = await confirmPayment(tx, pay!.id)
      await activatePaidInvoice(tx, s.invoiceId)
    })

    const canceled = expectOk(
      await owner.api.post<BillingOverview>(`${base}/cancel`),
      200
    )
    expect(canceled.subscription).toMatchObject({
      status: "canceling",
      cancelAtPeriodEnd: true,
    })
    const resumed = expectOk(
      await owner.api.post<BillingOverview>(`${base}/resume`),
      200
    )
    expect(resumed.subscription).toMatchObject({
      status: "active",
      cancelAtPeriodEnd: false,
    })
    expectFailure(
      await owner.api.post(`${base}/resume`),
      409,
      "INVALID_TRANSITION"
    )
  })

  it("lets a trial cancel, and refuses to cancel a row nobody bought", async () => {
    // A new organization starts on a Pro trial since #1919, and a trial cancels: the organization
    // holds access it can give up, and refusing would trap the one user who has decided against the
    // product until the trial runs out. The end state is the same either way - lapsed, then
    // restricted, then no plan modules - so cancelling is not a shortcut past anything.
    const { owner, org } = await createUserWithOrganization(t.app)
    const canceled = expectOk(
      await owner.api.post<BillingOverview>(
        `/billing/organizations/${org.id}/cancel`
      ),
      200
    )
    expect(canceled.subscription).toMatchObject({
      status: "canceling",
      cancelAtPeriodEnd: true,
    })

    // A `created` row is what creation attaches when no trial is configured (#1736): nobody bought
    // it, so cancelling it would be a one-click route to a locked organization. Stated here rather
    // than inherited, because the shipped default carries a trial.
    await db
      .insert(platformSettings)
      .values({
        key: NEW_ORG_DEFAULTS_SETTING_KEY,
        value: { defaultPlanCode: "free", trialDays: 0, defaultAppMode: null },
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: { defaultPlanCode: "free", trialDays: 0, defaultAppMode: null } },
      })
    let noTrialOrgId: string
    let noTrialOwner: typeof owner
    try {
      const made = await createUserWithOrganization(t.app)
      noTrialOrgId = made.org.id
      noTrialOwner = made.owner
    } finally {
      await db
        .delete(platformSettings)
        .where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    }
    const [row] = await db
      .select({ status: subscriptions.status })
      .from(subscriptions)
      .where(eq(subscriptions.orgId, noTrialOrgId))
    expect(row?.status, "no trial configured means the created row").toBe("created")
    expectFailure(
      await noTrialOwner.api.post(
        `/billing/organizations/${noTrialOrgId}/cancel`
      ),
      404,
      "NO_LIVE_SUBSCRIPTION"
    )
  })

  it("keeps another organization's invoices private", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    const inv = expectOk(
      await a.owner.api.post<{ invoice: BillingInvoice }>(
        `/billing/organizations/${a.org.id}/transfer-checkout`,
        {
          json: { planId, currency: "EGP", interval: "monthly" },
        }
      ),
      200
    )
    expectFailure(
      await b.owner.api.post(
        `/billing/organizations/${b.org.id}/invoices/${inv.invoice.id}/transfer`,
        {
          json: { reference: "HIJACK-1" },
        }
      ),
      404,
      "INVOICE_NOT_FOUND"
    )
  })
})
