import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "drizzle-orm"
import type {
  BillingInvoice,
  BillingOverview,
} from "@avuny/contracts/entitlement"
import {
  fakeGatewayFactory,
  hmacSha256Hex,
  ingestProviderEvent,
  resolveGateway,
  gatewayFactories,
} from "@avuny/entitlements"
import {
  organizations,
  payments,
  paymentProviders,
  planPrices,
  planVersions,
  plans,
  subscriptions,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "./test-support/index.js"

/** Automatic payment through a gateway: checkout, then a signed webhook activates the plan (real database). */
describe("billing by gateway (integration)", () => {
  let t: TestApp
  let db: typeof import("./db.js").db
  let planId: string
  let planVersionId: string
  const tag = `gw${Date.now()}`
  const secretVar = `TEST_FAKE_GATEWAY_${tag.toUpperCase()}`
  const secret = "whsec_test_123"

  beforeAll(async () => {
    process.env[secretVar] = JSON.stringify({ webhookSecret: secret })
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
    planVersionId = v!.id
    await db.insert(planPrices).values({
      planVersionId: v!.id,
      currency: "EGP",
      interval: "monthly",
      amountMinor: 90000,
    })
    await db
      .insert(paymentProviders)
      .values({
        code: "fake",
        name: "Fake gateway",
        environment: "test",
        isEnabled: true,
        currencies: ["EGP"],
        secretRef: secretVar,
      })
      .onConflictDoUpdate({
        target: [paymentProviders.code, paymentProviders.environment],
        set: { isEnabled: true, secretRef: secretVar, currencies: ["EGP"] },
      })
  })

  const signed = async (body: object) => {
    const raw = JSON.stringify(body)
    return {
      raw,
      headers: { "x-fake-signature": await hmacSha256Hex(secret, raw) },
    }
  }
  const webhook = async (body: object) => {
    const g = await resolveGateway(
      db,
      process.env,
      gatewayFactories,
      "fake",
      "test"
    )
    if (!g.ok) throw new Error(g.code)
    const { raw, headers } = await signed(body)
    const events = await g.provider.parseWebhook(raw, headers)
    const out = []
    for (const e of events)
      out.push(await db.transaction((tx) => ingestProviderEvent(tx, "fake", e)))
    return out
  }

  it("lists the gateway, opens a checkout, and activates only after the signed webhook", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/billing/organizations/${org.id}`
    const listed = expectOk(
      await owner.api.get<{
        plans: {
          id: string
          prices: { currency: string; amountMinor: number }[]
        }[]
      }>("/billing/plans"),
      200
    )
    expect(listed.plans.find((p) => p.id === planId)?.prices).toEqual([
      { currency: "EGP", interval: "monthly", amountMinor: 90000 },
    ])
    const view = expectOk(await owner.api.get<BillingOverview>(base), 200)
    expect(view.providers).toContainEqual({
      code: "fake",
      name: "Fake gateway",
      kind: "redirect",
      currencies: ["EGP"],
    })

    const res = expectOk(
      await owner.api.post<{ invoice: BillingInvoice; redirectUrl: string }>(
        `${base}/checkout`,
        {
          json: {
            planId,
            currency: "EGP",
            interval: "monthly",
            provider: "fake",
          },
        }
      ),
      200
    )
    expect(res.redirectUrl).toContain("fake-gateway.invalid")
    expect(res.invoice).toMatchObject({ status: "open", totalMinor: 90000 })

    const [pay] = await db
      .select()
      .from(payments)
      .where(eq(payments.invoiceId, res.invoice.id))
    expect(pay).toMatchObject({ provider: "fake", status: "pending" })

    // No access until the gateway confirms (Q25b). The organization already carries the
    // subscription creation gives it on the shipped default (#1736), so the assertion is that no
    // subscription on the plan being bought exists - not that the org has none at all.
    expect(
      await db
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.orgId, org.id), eq(subscriptions.planId, planId)))
    ).toHaveLength(0)

    const ev = {
      eventId: `evt_${tag}_1`,
      type: "payment_succeeded",
      paymentRef: pay!.providerRef,
      occurredAt: new Date().toISOString(),
      // What the gateway collected. Without it the event is refused, which is the point of #2138.
      amountMinor: 90_000,
      currency: "EGP",
    }
    expect(await webhook(ev)).toEqual([
      { duplicate: false, outcome: "applied" },
    ])
    expect(await webhook(ev)).toEqual([{ duplicate: true }])

    const after = expectOk(await owner.api.get<BillingOverview>(base), 200)
    expect(after.subscription).toMatchObject({
      planName: `Pro ${tag}`,
      status: "active",
    })
    expect(after.invoices[0]).toMatchObject({ status: "paid" })
  })

  it("rejects a bad signature, a failed payment keeps the invoice open, and unknown gateways are refused", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/billing/organizations/${org.id}`
    const res = expectOk(
      await owner.api.post<{ invoice: BillingInvoice }>(`${base}/checkout`, {
        json: {
          planId,
          currency: "EGP",
          interval: "monthly",
          provider: "fake",
        },
      }),
      200
    )
    const [pay] = await db
      .select()
      .from(payments)
      .where(eq(payments.invoiceId, res.invoice.id))
    const body = {
      eventId: `evt_${tag}_2`,
      type: "payment_failed",
      paymentRef: pay!.providerRef,
      occurredAt: new Date().toISOString(),
    }
    const provider = fakeGatewayFactory({
      code: "fake",
      environment: "test",
      config: {},
      secrets: { webhookSecret: secret },
    })
    await expect(
      provider.parseWebhook(JSON.stringify(body), { "x-fake-signature": "00" })
    ).rejects.toThrow("BAD_SIGNATURE")

    expect(await webhook(body)).toEqual([
      { duplicate: false, outcome: "applied" },
    ])
    const [after] = await db
      .select()
      .from(payments)
      .where(eq(payments.id, pay!.id))
    expect(after!.status).toBe("failed")
    expect(
      await db
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.orgId, org.id), eq(subscriptions.planId, planId))),
      "a failed payment never activates the plan it was buying"
    ).toHaveLength(0)

    expectFailure(
      await owner.api.post(`${base}/checkout`, {
        json: {
          planId,
          currency: "EGP",
          interval: "monthly",
          provider: "nope",
        },
      }),
      422,
      "GATEWAY_UNAVAILABLE"
    )
  })

  it("lets an organisation upgrade in a currency other than its own (#1546)", async () => {
    // The plan is also priced in USD and the gateway accepts USD, so a buyer
    // whose organisation currency has no plan prices is not locked out: the
    // billing currency is the priced, payable currency they pick.
    await db.insert(planPrices).values({
      planVersionId,
      currency: "USD",
      interval: "monthly",
      amountMinor: 1900,
    })
    await db
      .update(paymentProviders)
      .set({ currencies: ["EGP", "USD"] })
      .where(eq(paymentProviders.code, "fake"))
    try {
      const { owner, org } = await createUserWithOrganization(t.app)
      // An EGP organisation: its own currency is not the billing currency.
      // (No countryCode: the test countries table has no EG row, and the
      // fake provider accepts every country.)
      await db
        .update(organizations)
        .set({ defaultCurrency: "EGP" })
        .where(eq(organizations.id, org.id))
      const base = `/billing/organizations/${org.id}`
      const view = expectOk(await owner.api.get<BillingOverview>(base), 200)
      expect(view.providers).toContainEqual({
        code: "fake",
        name: "Fake gateway",
        kind: "redirect",
        currencies: ["EGP", "USD"],
      })
      const res = expectOk(
        await owner.api.post<{ invoice: BillingInvoice; redirectUrl: string }>(
          `${base}/checkout`,
          {
            json: {
              planId,
              currency: "USD",
              interval: "monthly",
              provider: "fake",
            },
          }
        ),
        200
      )
      expect(res.invoice).toMatchObject({
        status: "open",
        currency: "USD",
        totalMinor: 1900,
      })
      // A currency no provider accepts still cannot start a checkout.
      expectFailure(
        await owner.api.post(`${base}/checkout`, {
          json: {
            planId,
            currency: "EUR",
            interval: "monthly",
            provider: "fake",
          },
        }),
        422,
        "GATEWAY_UNAVAILABLE"
      )
    } finally {
      await db
        .update(paymentProviders)
        .set({ currencies: ["EGP"] })
        .where(eq(paymentProviders.code, "fake"))
    }
  })
})
